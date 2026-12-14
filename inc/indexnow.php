<?php
/**
 * IndexNow (SPEC §6): tell Bing, Yandex, Seznam, Naver... which pages changed, right after a
 * deploy. Google does not use IndexNow (it reads the sitemap).
 *
 * - Key: random 32-character hex, stored in the option qm_indexnow_key (made on first use),
 *   served as plain text at https://<site>/<key>.txt (the key file IndexNow checks).
 * - Ping: after each content sync (new theme Version = deploy) the created/updated pages are sent
 *   to api.indexnow.org from WP-Cron (never during a visitor's request). When "Discourage search
 *   engines" is switched off, every published page is sent once.
 * - Only on a public production site: never while search engines are discouraged, never on
 *   local/staging (wp_get_environment_type() !== 'production') or a localhost URL.
 * - Manual: `wp qm indexnow [--all] [--dry-run]`.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const QM_INDEXNOW_HOOK     = 'qm_indexnow_ping';

/**
 * The site's IndexNow key (created and saved on first use).
 *
 * @return string
 */
function qm_indexnow_key() {
	$key = (string) get_option( 'qm_indexnow_key', '' );
	if ( ! preg_match( '/^[a-f0-9]{32}$/', $key ) ) {
		$key = bin2hex( random_bytes( 16 ) );
		update_option( 'qm_indexnow_key', $key, false );
	}
	return $key;
}

/**
 * May this site ping IndexNow now?
 *
 * @return bool
 */
function qm_indexnow_active() {
	$host   = (string) wp_parse_url( home_url( '/' ), PHP_URL_HOST );
	$active = '1' === (string) get_option( 'blog_public' )
		&& 'production' === wp_get_environment_type()
		&& '' !== $host
		&& 'localhost' !== $host
		&& ! preg_match( '/^(127\.|\[?::1)/', $host );
	return (bool) apply_filters( 'qm_indexnow_active', $active );
}

/**
 * Serve the key file at /<key>.txt (the theme folder itself is closed by .htaccess).
 *
 * @param WP $wp Current request.
 */
function qm_indexnow_key_file( $wp ) {
	$key = (string) get_option( 'qm_indexnow_key', '' );
	if ( '' === $key || $wp->request !== $key . '.txt' ) {
		return;
	}
	status_header( 200 );
	header( 'Content-Type: text/plain; charset=utf-8' );
	header( 'X-Robots-Tag: noindex' );
	echo esc_html( $key );
	exit;
}
add_action( 'parse_request', 'qm_indexnow_key_file', 1 );

/**
 * Public URLs of the given pages (published only), plus the home page.
 *
 * @param array<int,int>|null $ids Page ids; null = every published page.
 * @return array<int,string>
 */
function qm_indexnow_urls( $ids = null ) {
	if ( null === $ids ) {
		$ids = get_posts(
			array(
				'post_type'      => 'page',
				'post_status'    => 'publish',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'orderby'        => 'ID',
				'order'          => 'ASC',
			)
		);
	}
	$urls = array();
	foreach ( $ids as $id ) {
		if ( 'publish' === get_post_status( (int) $id ) && 'page' === get_post_type( (int) $id ) ) {
			$urls[] = (string) get_permalink( (int) $id );
		}
	}
	if ( $urls ) {
		array_unshift( $urls, home_url( '/' ) );
	}
	return array_values( array_unique( array_filter( $urls ) ) );
}

/**
 * The JSON body IndexNow expects (max 10,000 URLs per request; the site is far below that).
 *
 * @param array<int,string> $urls Absolute URLs on this host.
 * @return array{host:string,key:string,keyLocation:string,urlList:array<int,string>}
 */
function qm_indexnow_payload( $urls ) {
	$key = qm_indexnow_key();
	return array(
		'host'        => (string) wp_parse_url( home_url( '/' ), PHP_URL_HOST ),
		'key'         => $key,
		'keyLocation' => home_url( '/' . $key . '.txt' ),
		'urlList'     => array_slice( array_values( $urls ), 0, 10000 ),
	);
}

/**
 * Send URLs to IndexNow now. Result is kept in the option qm_indexnow_last.
 *
 * @param array<int,string> $urls URLs.
 * @return int|string HTTP status code, or an error message.
 */
function qm_indexnow_send( $urls ) {
	if ( ! $urls ) {
		return 'no urls';
	}
	$response = wp_remote_post(
		QM_INDEXNOW_ENDPOINT,
		array(
			'timeout' => 15,
			'headers' => array( 'Content-Type' => 'application/json; charset=utf-8' ),
			'body'    => (string) wp_json_encode( qm_indexnow_payload( $urls ), JSON_UNESCAPED_SLASHES ),
		)
	);
	$result   = is_wp_error( $response ) ? $response->get_error_message() : (int) wp_remote_retrieve_response_code( $response );
	update_option(
		'qm_indexnow_last',
		array(
			'time'   => gmdate( 'c' ),
			'urls'   => count( $urls ),
			'result' => $result,
		),
		false
	);
	return $result;
}

/**
 * Queue a ping (WP-Cron, a few seconds later, off the visitor's request).
 *
 * @param array<int,int>|null $ids Page ids; null = every published page.
 */
function qm_indexnow_queue( $ids ) {
	if ( ! qm_indexnow_active() ) {
		return;
	}
	$args = array( null === $ids ? 'all' : implode( ',', array_map( 'intval', $ids ) ) );
	if ( ! wp_next_scheduled( QM_INDEXNOW_HOOK, $args ) ) {
		wp_schedule_single_event( time() + 10, QM_INDEXNOW_HOOK, $args );
	}
}

/**
 * Cron handler.
 *
 * @param string $ids "all" or comma-separated page ids.
 */
function qm_indexnow_run( $ids ) {
	if ( ! qm_indexnow_active() ) {
		return;
	}
	$list = 'all' === $ids ? null : array_filter( array_map( 'intval', explode( ',', (string) $ids ) ) );
	qm_indexnow_send( qm_indexnow_urls( $list ) );
}
add_action( QM_INDEXNOW_HOOK, 'qm_indexnow_run' );

/**
 * After a content sync (deploy): ping the pages that changed.
 *
 * @param array<string,mixed> $report Sync report (see qm_content_sync()).
 */
function qm_indexnow_after_sync( $report ) {
	$changed = array_map( 'intval', (array) ( $report['changed'] ?? array() ) );
	if ( $changed ) {
		qm_indexnow_queue( $changed );
	}
}
add_action( 'qm_content_synced', 'qm_indexnow_after_sync' );

/**
 * "Discourage search engines" switched off (launch): ping every page once.
 *
 * @param mixed $old_value Old value.
 * @param mixed $value     New value.
 */
function qm_indexnow_on_public( $old_value, $value ) {
	if ( '1' === (string) $value && '1' !== (string) $old_value ) {
		qm_indexnow_queue( null );
	}
}
add_action( 'update_option_blog_public', 'qm_indexnow_on_public', 10, 2 );

if ( defined( 'WP_CLI' ) && WP_CLI ) {
	/**
	 * Send pages to IndexNow.
	 *
	 * ## OPTIONS
	 *
	 * [--all]
	 * : Every published page (default: the pages changed by the last content sync).
	 *
	 * [--dry-run]
	 * : Print the JSON that would be sent, send nothing.
	 *
	 * @param array<int,string>    $args       Positional args.
	 * @param array<string,string> $assoc_args Flags.
	 */
	$qm_cli_indexnow = static function ( $args, $assoc_args ) {
		$report = (array) get_option( 'qm_content_last_report', array() );
		$urls   = qm_indexnow_urls( empty( $assoc_args['all'] ) ? array_map( 'intval', (array) ( $report['changed'] ?? array() ) ) : null );
		if ( ! empty( $assoc_args['dry-run'] ) ) {
			WP_CLI::line( (string) wp_json_encode( qm_indexnow_payload( $urls ), JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT ) );
			return;
		}
		if ( ! qm_indexnow_active() ) {
			WP_CLI::error( 'IndexNow is off: the site must be public (Settings > Reading) and in production.' );
		}
		$result = qm_indexnow_send( $urls );
		if ( 200 === $result || 202 === $result ) {
			WP_CLI::success( sprintf( 'Sent %d URLs (HTTP %d).', count( $urls ), $result ) );
			return;
		}
		WP_CLI::error( 'IndexNow answered: ' . $result );
	};
	WP_CLI::add_command( 'qm indexnow', $qm_cli_indexnow );
}
