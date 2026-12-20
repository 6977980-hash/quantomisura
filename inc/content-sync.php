<?php
/**
 * Git content -> WordPress pages.
 *
 * Every file in content/pages/*.md (front matter + Markdown) becomes a native WordPress page,
 * matched by slug. The sync runs once per theme version (bump "Version" in style.css to
 * re-sync), on theme activation, or on demand with `wp qm content-sync [--force]`.
 *
 * Front matter (simple "key: value" lines between --- markers):
 *   title        required
 *   slug         required, lowercase-with-dashes
 *   description  meta description (stored in _qm_description), max 155 characters
 *   seo_title    <title> text before " | QuantoMisura" when it must differ from the H1 (optional;
 *                the whole <title> stays within 60 characters, a unit test enforces it)
 *   image        OG/schema image, theme-relative path under assets/img/ (optional), e.g. the
 *                page's size chart assets/img/charts/letto-matrimoniale.webp. On misura pages the
 *                image is also shown as a figure (marker <!-- qm:chart -->, else after the first table)
 *   image_alt    Italian alt text of that image (required when the figure is shown)
 *   template     page template file, e.g. templates/page-misura.php (optional)
 *   status       publish (default) | draft
 *   review       pending | approved (Italian proofreading status, stored in _qm_review)
 *   menu_order   integer (optional; order in menus, hub lists and the home page)
 *   parent       slug of the hub page this page belongs to (breadcrumbs + hub list). Stored as
 *                meta, not post_parent, so URLs stay flat (/misure-letto-matrimoniale/).
 *   next         slug of the "Prossima domanda" page (optional)
 *   related      comma-separated slugs for "Misure correlate" (optional)
 *   checked      date the facts were last checked, YYYY-MM-DD (optional)
 *   item         "Ci sta?" tool: bed, mattress, shower, door, table, wardrobe, washer; "-<size id>" preselects a size (e.g. bed-matrimoniale)
 *   dataset      name of a data study in data/studies/<name>.json: adds a Dataset node to the page's JSON-LD
 *   front_page   true = this page is the static home page (sets Settings > Reading)
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_CONTENT_OPTION = 'qm_content_version';
const QM_CONTENT_LOCK   = 'qm_content_sync_lock';

/**
 * Folder holding the page Markdown files. Filterable so tests can point to fixtures.
 *
 * @return string
 */
function qm_content_dir() {
	return (string) apply_filters( 'qm_content_dir', QM_DIR . '/content/pages' );
}

/**
 * Parse a Markdown file with front matter.
 *
 * @param string $raw File contents.
 * @return array{meta: array<string,string>, body: string}|null Null when the front matter is missing.
 */
function qm_parse_front_matter( $raw ) {
	$raw = str_replace( array( "\r\n", "\r" ), "\n", $raw );
	$raw = (string) preg_replace( '/^\xEF\xBB\xBF/', '', $raw );
	if ( ! preg_match( '/^---\n(.*?)\n---\n?(.*)$/s', $raw, $m ) ) {
		return null;
	}
	$meta = array();
	foreach ( explode( "\n", $m[1] ) as $line ) {
		if ( '' === trim( $line ) || str_starts_with( ltrim( $line ), '#' ) ) {
			continue;
		}
		$pos = strpos( $line, ':' );
		if ( false === $pos ) {
			continue;
		}
		$key   = strtolower( trim( substr( $line, 0, $pos ) ) );
		$value = trim( substr( $line, $pos + 1 ) );
		if ( strlen( $value ) >= 2 && ( ( '"' === $value[0] && str_ends_with( $value, '"' ) ) || ( "'" === $value[0] && str_ends_with( $value, "'" ) ) ) ) {
			$value = substr( $value, 1, -1 );
		}
		$meta[ $key ] = $value;
	}
	return array(
		'meta' => $meta,
		'body' => $m[2],
	);
}

/**
 * Markdown -> HTML (Parsedown, trusted content from Git).
 *
 * @param string $markdown Markdown.
 * @return string
 */
function qm_markdown_to_html( $markdown ) {
	if ( ! class_exists( 'Parsedown' ) ) {
		require_once QM_DIR . '/inc/lib/Parsedown.php';
	}
	$parser = new Parsedown();
	return trim( (string) $parser->text( $markdown ) );
}

/**
 * Upsert all pages from the content folder.
 *
 * Fires "qm_content_synced" with the report (IndexNow pings the changed pages).
 *
 * @return array{created: int, updated: int, unchanged: int, drafted: int, errors: array<int,string>, changed: array<int,int>}
 */
function qm_content_sync() {
	$report = array(
		'created'   => 0,
		'updated'   => 0,
		'unchanged' => 0,
		'drafted'   => 0,
		'errors'    => array(),
		'changed'   => array(),
	);

	$files = glob( trailingslashit( qm_content_dir() ) . '*.md' );
	$files = false === $files ? array() : $files;
	sort( $files );

	$seen_sources = array();

	// Content comes from Git and is trusted: keep its HTML as written.
	kses_remove_filters();

	foreach ( $files as $file ) {
		$source = basename( $file );
		$raw    = qm_read_any_file( $file );
		$parsed = qm_parse_front_matter( $raw );
		if ( null === $parsed ) {
			$report['errors'][] = $source . ': front matter missing';
			continue;
		}
		$meta  = $parsed['meta'];
		$title = $meta['title'] ?? '';
		$slug  = sanitize_title( $meta['slug'] ?? '' );
		if ( '' === $title || '' === $slug ) {
			$report['errors'][] = $source . ': title and slug are required';
			continue;
		}
		$seen_sources[] = $source;

		$status   = ( 'draft' === ( $meta['status'] ?? '' ) ) ? 'draft' : 'publish';
		$template = $meta['template'] ?? '';
		if ( '' === $template || ! is_readable( QM_DIR . '/' . ltrim( $template, '/' ) ) ) {
			$template = 'default';
		}
		$hash = md5( $raw . '|' . $template );

		$existing = get_page_by_path( $slug, OBJECT, 'page' );
		if ( $existing instanceof WP_Post && get_post_meta( $existing->ID, '_qm_hash', true ) === $hash && $existing->post_status === $status ) {
			++$report['unchanged'];
			continue;
		}

		$postarr = array(
			'post_type'      => 'page',
			'post_title'     => $title,
			'post_name'      => $slug,
			'post_content'   => qm_markdown_to_html( $parsed['body'] ),
			'post_status'    => $status,
			'menu_order'     => (int) ( $meta['menu_order'] ?? 0 ),
			'page_template'  => $template,
			'comment_status' => 'closed',
			'ping_status'    => 'closed',
			'meta_input'     => array(
				'_qm_managed'     => 1,
				'_qm_source'      => $source,
				'_qm_hash'        => $hash,
				'_qm_description' => $meta['description'] ?? '',
				'_qm_review'      => $meta['review'] ?? 'pending',
				'_qm_parent'      => sanitize_title( $meta['parent'] ?? '' ),
				'_qm_next'        => sanitize_title( $meta['next'] ?? '' ),
				'_qm_related'     => implode( ',', qm_slug_list( $meta['related'] ?? '' ) ),
				'_qm_checked'     => qm_valid_date( $meta['checked'] ?? '' ),
				'_qm_item'        => sanitize_key( $meta['item'] ?? '' ),
				'_qm_dataset'     => sanitize_key( $meta['dataset'] ?? '' ),
				'_qm_seo_title'   => $meta['seo_title'] ?? '',
				'_qm_image'       => qm_valid_image_path( $meta['image'] ?? '' ),
				'_qm_image_alt'   => sanitize_text_field( $meta['image_alt'] ?? '' ),
			),
		);

		if ( $existing instanceof WP_Post ) {
			$postarr['ID'] = $existing->ID;
			$result        = wp_update_post( wp_slash( $postarr ), true );
			$key           = 'updated';
		} else {
			$result = wp_insert_post( wp_slash( $postarr ), true );
			$key    = 'created';
		}

		if ( is_wp_error( $result ) ) {
			$report['errors'][] = $source . ': ' . $result->get_error_message();
		} else {
			++$report[ $key ];
			$report['changed'][] = (int) $result;
		}
	}

	// The static home page comes from Git too (front_page: true), so nobody has to set it in wp-admin.
	foreach ( $files as $file ) {
		$parsed = qm_parse_front_matter( qm_read_any_file( $file ) );
		if ( null === $parsed || ! qm_is_true( $parsed['meta']['front_page'] ?? '' ) ) {
			continue;
		}
		$home = get_page_by_path( sanitize_title( $parsed['meta']['slug'] ?? '' ), OBJECT, 'page' );
		if ( $home instanceof WP_Post && 'publish' === $home->post_status ) {
			update_option( 'show_on_front', 'page' );
			update_option( 'page_on_front', $home->ID );
		}
		break;
	}

	kses_init_filters();

	// Managed pages whose Markdown file was removed are moved to draft (never deleted).
	$orphans = get_posts(
		array(
			'post_type'      => 'page',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_key'       => '_qm_managed', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- runs once per deploy.
			'meta_value'     => '1', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- runs once per deploy.
		)
	);
	foreach ( $orphans as $page_id ) {
		if ( ! in_array( get_post_meta( (int) $page_id, '_qm_source', true ), $seen_sources, true ) ) {
			wp_update_post(
				array(
					'ID'          => (int) $page_id,
					'post_status' => 'draft',
				)
			);
			++$report['drafted'];
		}
	}

	do_action( 'qm_content_synced', $report );

	return $report;
}

/**
 * Read a file by absolute path ('' when unreadable).
 *
 * @param string $file Absolute path.
 * @return string
 */
function qm_read_any_file( $file ) {
	if ( ! is_readable( $file ) ) {
		return '';
	}
	$contents = file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
	return false === $contents ? '' : $contents;
}

/**
 * Comma-separated slugs -> clean list (empty items dropped, duplicates removed).
 *
 * @param string $value Raw front matter value.
 * @return array<int,string>
 */
function qm_slug_list( $value ) {
	$slugs = array_map( 'sanitize_title', explode( ',', $value ) );
	return array_values( array_unique( array_filter( $slugs ) ) );
}

/**
 * A YYYY-MM-DD date that really exists, else ''.
 *
 * @param string $value Raw front matter value.
 * @return string
 */
function qm_valid_date( $value ) {
	$value = trim( $value );
	if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m ) ) {
		return '';
	}
	return checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ? $value : '';
}

/**
 * Theme-relative image path under assets/img/ ('' when invalid or the file is missing).
 *
 * @param string $value Raw front matter value.
 * @return string
 */
function qm_valid_image_path( $value ) {
	$value = ltrim( trim( $value ), '/' );
	if ( str_contains( $value, '..' ) || ! preg_match( '#^assets/img/[a-z0-9/_-]+\.(webp|png|jpe?g)$#', $value ) ) {
		return '';
	}
	return is_readable( QM_DIR . '/' . $value ) ? $value : '';
}

/**
 * Front matter boolean.
 *
 * @param string $value Raw front matter value.
 * @return bool
 */
function qm_is_true( $value ) {
	return in_array( strtolower( trim( $value ) ), array( 'true', 'yes', '1', 'si', 'sì' ), true );
}

/**
 * Run the sync once per theme version, guarded by a lock so parallel requests do not race.
 */
function qm_maybe_content_sync() {
	$version = qm_theme_version();
	if ( get_option( QM_CONTENT_OPTION ) === $version ) {
		return;
	}

	$lock = (int) get_option( QM_CONTENT_LOCK, 0 );
	if ( $lock && ( time() - $lock ) < 5 * MINUTE_IN_SECONDS ) {
		return;
	}
	if ( $lock ) {
		delete_option( QM_CONTENT_LOCK );
	}
	if ( ! add_option( QM_CONTENT_LOCK, time(), '', false ) ) {
		return;
	}

	try {
		$report = qm_content_sync();
		update_option( QM_CONTENT_OPTION, $version, true );
		update_option( 'qm_content_last_report', $report, false );
	} finally {
		delete_option( QM_CONTENT_LOCK );
	}
}
add_action( 'init', 'qm_maybe_content_sync', 20 );

/**
 * Force a sync after the theme is activated.
 */
function qm_content_sync_on_activation() {
	delete_option( QM_CONTENT_OPTION );
}
add_action( 'after_switch_theme', 'qm_content_sync_on_activation' );

if ( defined( 'WP_CLI' ) && WP_CLI ) {
	/**
	 * Sync pages from content/pages/*.md.
	 *
	 * ## OPTIONS
	 *
	 * [--force]
	 * : Run even if this theme version was already synced.
	 *
	 * @param array<int,string>    $args       Positional args.
	 * @param array<string,string> $assoc_args Flags.
	 */
	$qm_cli_sync = static function ( $args, $assoc_args ) {
		if ( empty( $assoc_args['force'] ) && get_option( QM_CONTENT_OPTION ) === qm_theme_version() ) {
			WP_CLI::success( 'Already synced for version ' . qm_theme_version() . '. Use --force to run again.' );
			return;
		}
		$report = qm_content_sync();
		update_option( QM_CONTENT_OPTION, qm_theme_version(), true );
		update_option( 'qm_content_last_report', $report, false );
		foreach ( $report['errors'] as $error ) {
			WP_CLI::warning( $error );
		}
		$summary = sprintf( 'created %d, updated %d, unchanged %d, drafted %d', $report['created'], $report['updated'], $report['unchanged'], $report['drafted'] );
		if ( $report['errors'] ) {
			WP_CLI::error( $summary . ', errors ' . count( $report['errors'] ) );
		}
		WP_CLI::success( $summary );
	};
	WP_CLI::add_command( 'qm content-sync', $qm_cli_sync );
}
