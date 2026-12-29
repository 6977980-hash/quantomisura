<?php
/**
 * Launch helpers (Phase 6).
 *
 * - Purge the LiteSpeed page cache after a content sync and when "Discourage search engines"
 *   changes, so cached HTML never keeps old text or the old noindex tag. The action is a no-op
 *   when LiteSpeed Cache is not active.
 * - Purge it again just after New Year (Italian time), so the footer year is never last year's.
 * - A "QuantoMisura: launch status" dashboard widget for admins: search engine visibility, a stray
 *   static robots.txt / ads.txt in the WordPress root, AdSense / GA4 ids, IndexNow, content sync.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Empty the whole LiteSpeed page cache (no-op without the plugin).
 */
function qm_purge_page_cache() {
	do_action( 'litespeed_purge_all' );
}
add_action( 'qm_content_synced', 'qm_purge_page_cache', 5 );
add_action( 'update_option_blog_public', 'qm_purge_page_cache', 5 );
add_action( 'qm_new_year_purge', 'qm_purge_page_cache' );

/**
 * Current year in Italy (the site's WordPress timezone is UTC).
 *
 * @return string
 */
function qm_current_year() {
	return ( new DateTimeImmutable( 'now', new DateTimeZone( 'Europe/Rome' ) ) )->format( 'Y' );
}

/**
 * Keep one WP-Cron purge scheduled for the next 1 January, 00:05 Italian time.
 */
function qm_schedule_new_year_purge() {
	if ( ! wp_next_scheduled( 'qm_new_year_purge' ) ) {
		$next = new DateTimeImmutable( ( (int) qm_current_year() + 1 ) . '-01-01 00:05:00', new DateTimeZone( 'Europe/Rome' ) );
		wp_schedule_single_event( $next->getTimestamp(), 'qm_new_year_purge' );
	}
}
add_action( 'init', 'qm_schedule_new_year_purge' );

/**
 * Lines of the launch status widget: label => [ok, text].
 *
 * @return array<string,array{0:bool,1:string}>
 */
function qm_launch_status() {
	$config   = qm_ad_config();
	$slots    = array_filter( $config['slots'] );
	$public   = '1' === (string) get_option( 'blog_public' );
	$robots   = file_exists( ABSPATH . 'robots.txt' );
	$ads_txt  = file_exists( ABSPATH . 'ads.txt' );
	$last     = (array) get_option( 'qm_indexnow_last', array() );
	$key      = (string) get_option( 'qm_indexnow_key', '' );
	$verify   = qm_site()['verification'];
	$gsc_file = '' !== $verify['google_file'];
	$gsc_tag  = '' !== $verify['google'];
	$pending  = get_posts(
		array(
			'post_type'      => 'page',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_key'       => '_qm_review', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- admin widget only.
			'meta_value'     => 'pending', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- admin widget only.
		)
	);

	return array(
		'Search engines' => array( $public, $public ? 'Visible (indexing allowed).' : 'Blocked: Settings > Reading > "Discourage search engines" is ticked.' ),
		'Search Console' => array(
			$gsc_file || $gsc_tag,
			$gsc_file || $gsc_tag
				? trim( ( $gsc_file ? 'Verification file: ' . home_url( '/' . $verify['google_file'] . '.html' ) . '. ' : '' ) . ( $gsc_tag ? 'Verification meta tag on the home page.' : '' ) )
				: 'No verification in content/site.json (fine if the property is verified by DNS).',
		),
		'robots.txt'     => array( ! $robots, $robots ? 'A static robots.txt file is in public_html. Delete it: it hides the theme robots.txt and the sitemap line.' : 'Served by the theme (with the sitemap line).' ),
		'AdSense id'     => array( '' !== $config['client'], '' !== $config['client'] ? $config['client'] : 'Not set (inc/ads.php).' ),
		'Ad units'       => array( $config['ads'] && count( $slots ) === count( $config['slots'] ), sprintf( '%d of %d slot ids set, real units %s.', count( $slots ), count( $config['slots'] ), $config['ads'] ? 'ON' : 'OFF (until AdSense approval)' ) ),
		'ads.txt'        => array( $ads_txt, $ads_txt ? 'Present in public_html.' : 'Missing: upload it after AdSense approval.' ),
		'GA4'            => array( '' !== $config['ga4'], '' !== $config['ga4'] ? $config['ga4'] : 'Not set (inc/ads.php).' ),
		'IndexNow'       => array(
			isset( $last['result'] ) && in_array( (int) $last['result'], array( 200, 202 ), true ),
			( '' !== $key ? 'Key file: ' . home_url( '/' . $key . '.txt' ) . '. ' : 'No key yet. ' )
			. ( isset( $last['time'] ) ? sprintf( 'Last ping %s, %d URLs, result %s.', $last['time'], (int) ( $last['urls'] ?? 0 ), (string) $last['result'] ) : 'Not pinged yet (starts when search engines are allowed).' ),
		),
		'Content sync'   => array( get_option( QM_CONTENT_OPTION ) === qm_theme_version(), sprintf( 'Synced version %s (theme %s).', (string) get_option( QM_CONTENT_OPTION, '-' ), qm_theme_version() ) ),
		'Italian review' => array( ! $pending, $pending ? sprintf( '%d published pages still have review: pending.', count( $pending ) ) : 'All pages proofread.' ),
	);
}

/**
 * Print the widget.
 */
function qm_launch_widget() {
	echo '<table class="widefat striped"><tbody>';
	foreach ( qm_launch_status() as $label => $line ) {
		printf(
			'<tr><th scope="row">%1$s %2$s</th><td>%3$s</td></tr>',
			$line[0] ? '&#9989;' : '&#9888;&#65039;',
			esc_html( $label ),
			esc_html( $line[1] )
		);
	}
	echo '</tbody></table>';
}

/**
 * Register the widget for admins.
 */
function qm_launch_dashboard() {
	if ( current_user_can( 'manage_options' ) ) {
		wp_add_dashboard_widget( 'qm_launch_status', 'QuantoMisura: launch status', 'qm_launch_widget' );
	}
}
add_action( 'wp_dashboard_setup', 'qm_launch_dashboard' );
