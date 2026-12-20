<?php
/**
 * Theme supports, front-end cleanup and security headers.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Theme supports.
 */
function qm_setup() {
	add_theme_support( 'title-tag' );
	add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
	add_theme_support( 'responsive-embeds' );
	remove_theme_support( 'core-block-patterns' );
}
add_action( 'after_setup_theme', 'qm_setup' );

/**
 * The site is 100% Italian: force lang="it-IT" on the front end.
 *
 * @param string $output Language attributes.
 * @return string
 */
function qm_language_attributes( $output ) {
	if ( is_admin() ) {
		return $output;
	}
	return 'lang="it-IT"';
}
add_filter( 'language_attributes', 'qm_language_attributes' );

/**
 * Remove head clutter (emoji, oEmbed, generator, RSD, shortlink, feeds).
 */
function qm_cleanup_head() {
	remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
	remove_action( 'wp_print_styles', 'print_emoji_styles' );
	remove_action( 'admin_print_scripts', 'print_emoji_detection_script' );
	remove_action( 'admin_print_styles', 'print_emoji_styles' );
	remove_filter( 'the_content_feed', 'wp_staticize_emoji' );
	remove_filter( 'comment_text_rss', 'wp_staticize_emoji' );
	remove_filter( 'wp_mail', 'wp_staticize_emoji_for_email' );
	add_filter( 'emoji_svg_url', '__return_false' );

	remove_action( 'wp_head', 'wp_generator' );
	remove_action( 'wp_head', 'rsd_link' );
	remove_action( 'wp_head', 'wlwmanifest_link' );
	remove_action( 'wp_head', 'wp_shortlink_wp_head' );
	remove_action( 'wp_head', 'feed_links', 2 );
	remove_action( 'wp_head', 'feed_links_extra', 3 );
	remove_action( 'wp_head', 'rest_output_link_wp_head' );
	remove_action( 'wp_head', 'wp_oembed_add_discovery_links' );
	remove_action( 'wp_head', 'wp_oembed_add_host_js' );
	remove_action( 'template_redirect', 'rest_output_link_header', 11 );
	remove_action( 'template_redirect', 'wp_shortlink_header', 11 );
	add_filter( 'the_generator', '__return_empty_string' );
}
add_action( 'init', 'qm_cleanup_head' );

/**
 * Visitors get no jQuery, no block-library CSS, no global styles, no Dashicons.
 * Logged-in users keep them (admin bar needs Dashicons).
 */
function qm_dequeue_frontend_assets() {
	if ( is_admin() ) {
		return;
	}
	wp_dequeue_style( 'wp-block-library' );
	wp_dequeue_style( 'wp-block-library-theme' );
	wp_dequeue_style( 'global-styles' );
	wp_dequeue_style( 'classic-theme-styles' );
	wp_dequeue_style( 'core-block-supports' );
	if ( ! is_user_logged_in() ) {
		wp_dequeue_style( 'dashicons' );
		wp_deregister_script( 'jquery' );
		wp_dequeue_script( 'wp-embed' );
	}
}
add_action( 'wp_enqueue_scripts', 'qm_dequeue_frontend_assets', 100 );

// No global-styles SVG filters / inline block CSS on the front end.
remove_action( 'wp_body_open', 'wp_global_styles_render_svg_filters' );
remove_action( 'wp_enqueue_scripts', 'wp_enqueue_global_styles' );
remove_action( 'wp_footer', 'wp_enqueue_global_styles', 1 );
add_filter( 'should_load_separate_core_block_assets', '__return_true' );

/**
 * Inline the small base stylesheet (no extra request, no render blocking).
 */
function qm_inline_base_css() {
	$css = qm_read_file( 'assets/css/main.css' );
	if ( '' === $css ) {
		return;
	}
	// Strip comments and line breaks; the file is ours and contains no user input.
	$css = (string) preg_replace( '#/\*.*?\*/#s', '', $css );
	$css = trim( (string) preg_replace( '/\s*\n\s*/', '', $css ) );
	echo '<style id="qm-base">' . $css . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static theme CSS.
}
add_action( 'wp_head', 'qm_inline_base_css', 8 );

/* -------------------------------------------------------------------------
 * Features the site does not use.
 * ---------------------------------------------------------------------- */

// XML-RPC: no authenticated methods and no pingbacks (the endpoint itself is core, outside the theme).
add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'xmlrpc_methods', '__return_empty_array' );

/**
 * Drop the X-Pingback header.
 *
 * @param array<string,string> $headers Headers.
 * @return array<string,string>
 */
function qm_remove_pingback_header( $headers ) {
	unset( $headers['X-Pingback'] );
	return $headers;
}
add_filter( 'wp_headers', 'qm_remove_pingback_header' );

// Comments and pings closed everywhere.
add_filter( 'comments_open', '__return_false', 20 );
add_filter( 'pings_open', '__return_false', 20 );
add_filter( 'comments_array', '__return_empty_array', 10 );

/**
 * Remove comment support from post types.
 */
function qm_disable_comment_support() {
	foreach ( array( 'post', 'page', 'attachment' ) as $type ) {
		remove_post_type_support( $type, 'comments' );
		remove_post_type_support( $type, 'trackbacks' );
	}
}
add_action( 'init', 'qm_disable_comment_support', 100 );

/**
 * Hide the comments menu in wp-admin.
 */
function qm_remove_comments_menu() {
	remove_menu_page( 'edit-comments.php' );
}
add_action( 'admin_menu', 'qm_remove_comments_menu' );

/**
 * The site is pages only: archives, feeds, search results and attachment pages are thin or
 * empty, so send them away. Attachments go to their parent page (or home). Author, date,
 * category, tag and other taxonomy archives, the blog index, feeds (site, comments, per page)
 * and internal search (?s=, no search box on the site) return 404.
 */
function qm_redirect_thin_archives() {
	if ( is_attachment() ) {
		$parent = (int) wp_get_post_parent_id( get_queried_object_id() );
		wp_safe_redirect( $parent ? get_permalink( $parent ) : home_url( '/' ), 301 );
		exit;
	}
	$thin = is_author() || is_date() || is_category() || is_tag() || is_tax() || is_feed()
		|| is_search() || is_post_type_archive() || ( is_home() && ! is_front_page() );
	if ( $thin ) {
		global $wp_query;
		$wp_query->set_404();
		status_header( 404 );
		nocache_headers();
		// Feeds already got an RSS content type in WP::send_headers(); the 404 page is HTML.
		header( 'Content-Type: text/html; charset=' . get_option( 'blog_charset' ) );
		if ( is_feed() ) {
			// set_404() keeps the feed flag, so core would still print the (empty) feed: show the
			// 404 template now instead. Clear the flag first: on feeds core loads every block
			// stylesheet (wp_should_load_separate_core_block_assets() is false), ~50 KB of CSS.
			$wp_query->is_feed = false;
			include get_404_template();
			exit;
		}
	}
}
add_action( 'template_redirect', 'qm_redirect_thin_archives' );

// Hide user list from the public REST API and author sitemaps (no username leaks).
add_filter(
	'rest_endpoints',
	static function ( $endpoints ) {
		if ( ! is_user_logged_in() ) {
			unset( $endpoints['/wp/v2/users'], $endpoints['/wp/v2/users/(?P<id>[\d]+)'] );
		}
		return $endpoints;
	}
);

/* -------------------------------------------------------------------------
 * Security headers (front end). HSTS: one year, this host only (no includeSubDomains, no
 * preload), sent only over HTTPS; http and www already redirect to https://quantomisura.com.
 * ---------------------------------------------------------------------- */

/**
 * Send security headers on front-end responses.
 */
function qm_security_headers() {
	if ( is_admin() || headers_sent() ) {
		return;
	}
	header( 'X-Content-Type-Options: nosniff' );
	header( 'X-Frame-Options: SAMEORIGIN' );
	header( 'Referrer-Policy: strict-origin-when-cross-origin' );
	header( 'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()' );
	if ( is_ssl() ) {
		header( 'Strict-Transport-Security: max-age=31536000' );
	}
}
add_action( 'send_headers', 'qm_security_headers' );
