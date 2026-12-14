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
 *   description  meta description (stored in _qm_description)
 *   template     page template file, e.g. templates/page-misura.php (optional)
 *   status       publish (default) | draft
 *   review       pending | approved (Italian proofreading status, stored in _qm_review)
 *   menu_order   integer (optional)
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
 * @return array{created: int, updated: int, unchanged: int, drafted: int, errors: array<int,string>}
 */
function qm_content_sync() {
	$report = array(
		'created'   => 0,
		'updated'   => 0,
		'unchanged' => 0,
		'drafted'   => 0,
		'errors'    => array(),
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
		}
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
