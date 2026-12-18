<?php
/**
 * SEO tags (SPEC §6): <title>, meta description, self-canonical, robots meta, Open Graph and
 * Twitter tags, plus the virtual robots.txt.
 *
 * Search engine visibility (Settings > Reading, "blog_public") always wins: while it is off,
 * WordPress core prints noindex and robots.txt disallows everything, and this file keeps that.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_TITLE_MAX       = 60;
const QM_DESCRIPTION_MAX = 155;

/**
 * Site identity from content/site.json (cached). Missing keys get safe defaults.
 *
 * @return array{name:string,logo:string,same_as:array<int,string>,author:array{name:string,job_title:string,page:string,same_as:array<int,string>},verification:array{google:string,google_file:string,bing:string}}
 */
function qm_site() {
	static $site = null;
	if ( null !== $site ) {
		return $site;
	}
	$raw    = json_decode( qm_read_file( 'content/site.json' ), true );
	$raw    = is_array( $raw ) ? $raw : array();
	$author = isset( $raw['author'] ) && is_array( $raw['author'] ) ? $raw['author'] : array();
	$verify = isset( $raw['verification'] ) && is_array( $raw['verification'] ) ? $raw['verification'] : array();
	$token  = static fn( $value ) => is_string( $value ) ? (string) preg_replace( '/[^A-Za-z0-9_\-]/', '', $value ) : '';
	$urls   = static function ( $values ) {
		return array_values( array_filter( is_array( $values ) ? $values : array(), static fn( $url ) => is_string( $url ) && str_starts_with( $url, 'https://' ) ) );
	};
	$site   = array(
		'name'         => isset( $raw['name'] ) && is_string( $raw['name'] ) && '' !== $raw['name'] ? $raw['name'] : 'QuantoMisura',
		'logo'         => isset( $raw['logo'] ) && is_string( $raw['logo'] ) ? $raw['logo'] : '',
		'same_as'      => $urls( $raw['same_as'] ?? array() ),
		'author'       => array(
			'name'      => trim( (string) ( $author['name'] ?? '' ) ),
			'job_title' => trim( (string) ( $author['job_title'] ?? '' ) ),
			'page'      => sanitize_title( (string) ( $author['page'] ?? '' ) ),
			'same_as'   => $urls( $author['same_as'] ?? array() ),
		),
		'verification' => array(
			'google'      => $token( $verify['google'] ?? '' ),
			'google_file' => $token( $verify['google_file'] ?? '' ),
			'bing'        => $token( $verify['bing'] ?? '' ),
		),
	);
	return $site;
}

/**
 * Length in characters (UTF-8).
 *
 * @param string $text Text.
 * @return int
 */
function qm_strlen( $text ) {
	return function_exists( 'mb_strlen' ) ? mb_strlen( $text, 'UTF-8' ) : strlen( $text );
}

/**
 * Shorten text to $max characters at a word boundary, adding "…" when cut.
 *
 * @param string $text Text.
 * @param int    $max  Max characters (including the ellipsis).
 * @return string
 */
function qm_shorten( $text, $max ) {
	$text = trim( (string) preg_replace( '/\s+/u', ' ', $text ) );
	if ( qm_strlen( $text ) <= $max ) {
		return $text;
	}
	$cut   = function_exists( 'mb_substr' ) ? mb_substr( $text, 0, $max - 1, 'UTF-8' ) : substr( $text, 0, $max - 1 );
	$space = strrpos( $cut, ' ' );
	if ( false !== $space && $space > 0 ) {
		$cut = substr( $cut, 0, $space );
	}
	return rtrim( $cut, ' ,;:.-' ) . '…';
}

/**
 * The page's own title text, without the site name (H1 or front matter "seo_title").
 *
 * @return string '' when the request has none (404, archives).
 */
function qm_seo_base_title() {
	if ( is_404() ) {
		return 'Pagina non trovata';
	}
	if ( ! is_singular() ) {
		return '';
	}
	$id    = get_queried_object_id();
	$title = trim( (string) get_post_meta( $id, '_qm_seo_title', true ) );
	if ( '' === $title && ! is_front_page() ) {
		$title = trim( wp_strip_all_tags( get_the_title( $id ) ) );
	}
	return $title;
}

/**
 * Full <title>: "<title> | QuantoMisura" (≤ 60 characters). Home: "QuantoMisura | <tagline>".
 * When the suffix does not fit, the page title is used alone (shortened if needed).
 *
 * @return string
 */
function qm_document_title() {
	$brand = qm_site()['name'];
	if ( is_front_page() ) {
		$tagline = qm_seo_base_title();
		$tagline = '' !== $tagline ? $tagline : trim( (string) get_bloginfo( 'description' ) );
		$full    = '' !== $tagline ? $brand . ' | ' . $tagline : $brand;
		return qm_strlen( $full ) <= QM_TITLE_MAX ? $full : qm_shorten( $full, QM_TITLE_MAX );
	}
	$base = qm_seo_base_title();
	if ( '' === $base ) {
		return $brand;
	}
	$full = $base . ' | ' . $brand;
	return qm_strlen( $full ) <= QM_TITLE_MAX ? $full : qm_shorten( $base, QM_TITLE_MAX );
}

/**
 * Hook: replace the core document title.
 *
 * @return string
 */
function qm_pre_document_title() {
	return is_admin() ? '' : qm_document_title();
}
add_filter( 'pre_get_document_title', 'qm_pre_document_title' );

/**
 * Meta description for the current request ('' when none), max 155 characters.
 *
 * @return string
 */
function qm_meta_description() {
	$description = '';
	if ( is_singular() ) {
		$description = (string) get_post_meta( get_queried_object_id(), '_qm_description', true );
	}
	if ( '' === trim( $description ) && ( is_front_page() || is_home() ) ) {
		$description = (string) get_bloginfo( 'description' );
	}
	return qm_shorten( $description, QM_DESCRIPTION_MAX );
}

/**
 * Self-canonical URL of the current request ('' for 404 and anything that is not a page).
 * Query strings (tracking, tool experiments) never reach the canonical.
 *
 * @return string
 */
function qm_canonical_url() {
	if ( is_404() || is_search() ) {
		return '';
	}
	if ( is_front_page() ) {
		return home_url( '/' );
	}
	if ( is_singular() ) {
		$url = get_permalink( get_queried_object_id() );
		return is_string( $url ) ? $url : '';
	}
	return '';
}

/**
 * The request carries a query string that is not just tracking (utm_*, gclid, fbclid, ...).
 *
 * @return bool
 */
function qm_has_state_query() {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only check of the key names.
	foreach ( array_keys( $_GET ) as $key ) {
		if ( ! preg_match( '/^(utm_[a-z_]+|gclid|gbraid|wbraid|fbclid|msclkid|srsltid)$/', (string) $key ) ) {
			return true;
		}
	}
	return false;
}

/**
 * Robots meta via core wp_robots: core already adds max-image-preview:large (public site) or
 * noindex, nofollow (search engines discouraged). We add noindex for 404, search, and URLs with
 * a non-tracking query string, so tool state or odd parameters never become indexable pages.
 *
 * @param array<string,bool|string> $robots Robots directives.
 * @return array<string,bool|string>
 */
function qm_wp_robots( $robots ) {
	if ( is_404() || is_search() || ( ! is_admin() && qm_has_state_query() ) ) {
		$robots['noindex'] = true;
		if ( empty( $robots['nofollow'] ) ) {
			$robots['follow'] = true;
		}
		unset( $robots['index'] );
	}
	if ( empty( $robots['noindex'] ) && (bool) get_option( 'blog_public' ) ) {
		$robots['max-image-preview'] = 'large';
	}
	return $robots;
}
add_filter( 'wp_robots', 'qm_wp_robots', 20 );

/**
 * Social image for the current page: front matter "image", else the site logo.
 *
 * @return array{url:string,width:int,height:int,type:string}|null
 */
function qm_seo_image() {
	$path = is_singular() ? (string) get_post_meta( get_queried_object_id(), '_qm_image', true ) : '';
	if ( '' === $path || ! is_readable( QM_DIR . '/' . $path ) ) {
		$path = qm_site()['logo'];
	}
	$file = QM_DIR . '/' . ltrim( $path, '/' );
	if ( '' === $path || ! is_readable( $file ) ) {
		return null;
	}
	$size = wp_getimagesize( $file );
	if ( ! $size ) {
		return null;
	}
	return array(
		'url'    => QM_URI . '/' . ltrim( $path, '/' ),
		'width'  => (int) $size[0],
		'height' => (int) $size[1],
		'type'   => (string) ( $size['mime'] ?? '' ),
	);
}

/**
 * Open Graph type for the current page: article for "misura" pages, website otherwise.
 *
 * @return string
 */
function qm_og_type() {
	return ( is_page() && ! is_front_page() && QM_TPL_MISURA === get_page_template_slug( get_queried_object_id() ) ) ? 'article' : 'website';
}

/**
 * Print description, canonical, Open Graph and Twitter tags.
 */
function qm_print_seo_tags() {
	$description = qm_meta_description();
	$canonical   = qm_canonical_url();
	$tags        = array();

	if ( '' !== $description ) {
		$tags[] = sprintf( '<meta name="description" content="%s">', esc_attr( $description ) );
	}
	if ( '' !== $canonical ) {
		$tags[] = sprintf( '<link rel="canonical" href="%s">', esc_url( $canonical ) );
	}
	// Search Console / Bing ownership (HTML-tag method), from content/site.json, home page only.
	if ( is_front_page() ) {
		$verify = qm_site()['verification'];
		if ( '' !== $verify['google'] ) {
			$tags[] = sprintf( '<meta name="google-site-verification" content="%s">', esc_attr( $verify['google'] ) );
		}
		if ( '' !== $verify['bing'] ) {
			$tags[] = sprintf( '<meta name="msvalidate.01" content="%s">', esc_attr( $verify['bing'] ) );
		}
	}

	if ( '' !== $canonical ) {
		$title = is_front_page() ? qm_document_title() : ( '' !== qm_seo_base_title() ? qm_seo_base_title() : qm_document_title() );
		$og    = array(
			'og:locale'    => 'it_IT',
			'og:site_name' => qm_site()['name'],
			'og:type'      => qm_og_type(),
			'og:title'     => $title,
			'og:url'       => $canonical,
		);
		if ( '' !== $description ) {
			$og['og:description'] = $description;
		}
		$image = qm_seo_image();
		if ( $image ) {
			$og['og:image']        = $image['url'];
			$og['og:image:width']  = (string) $image['width'];
			$og['og:image:height'] = (string) $image['height'];
			if ( '' !== $image['type'] ) {
				$og['og:image:type'] = $image['type'];
			}
		}
		if ( 'article' === $og['og:type'] ) {
			$og['article:modified_time'] = qm_modified_iso( get_queried_object_id() );
		}
		foreach ( $og as $property => $content ) {
			$tags[] = sprintf( '<meta property="%s" content="%s">', esc_attr( $property ), esc_attr( $content ) );
		}
		$large  = $image && $image['width'] >= 600 && $image['width'] > $image['height'];
		$tags[] = sprintf( '<meta name="twitter:card" content="%s">', $large ? 'summary_large_image' : 'summary' );
	}

	if ( $tags ) {
		echo implode( "\n", $tags ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each tag escaped above.
	}
}
add_action( 'wp_head', 'qm_print_seo_tags', 2 );

// Our canonical replaces core's (one canonical per page, also on the static front page).
remove_action( 'wp_head', 'rel_canonical' );

/**
 * Last-modified time of a page as ISO 8601: the "checked" date when it is newer than the post.
 *
 * @param int $post_id Page ID.
 * @return string
 */
function qm_modified_iso( $post_id ) {
	$modified = (string) get_post_modified_time( 'c', true, $post_id );
	$checked  = (string) get_post_meta( $post_id, '_qm_checked', true );
	if ( '' !== $checked ) {
		$checked_iso = $checked . 'T00:00:00+00:00';
		if ( '' === $modified || strtotime( $checked_iso ) > strtotime( $modified ) ) {
			return $checked_iso;
		}
	}
	return $modified;
}

/**
 * Virtual robots.txt: allow everyone (AI crawlers named explicitly), keep wp-admin out,
 * point to the core sitemap. While search engines are discouraged, core's "Disallow: /" stays.
 *
 * @param string $output Core robots.txt.
 * @param bool   $is_public Whether the site is public (blog_public).
 * @return string
 */
function qm_robots_txt( $output, $is_public ) {
	if ( ! $is_public ) {
		return $output;
	}
	$agents = array( '*', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended' );
	$lines  = array();
	foreach ( $agents as $agent ) {
		$lines[] = 'User-agent: ' . $agent;
	}
	$lines[] = 'Disallow: /wp-admin/';
	$lines[] = 'Allow: /wp-admin/admin-ajax.php';
	$lines[] = '';
	$lines[] = 'Sitemap: ' . home_url( '/wp-sitemap.xml' );
	return implode( "\n", $lines ) . "\n";
}
add_filter( 'robots_txt', 'qm_robots_txt', 20, 2 );

/**
 * Search Console HTML-file verification: serve /<google_file>.html from content/site.json at the
 * site root (the theme folder is closed by .htaccess, and a manual upload to public_html is easy
 * to lose). The body is exactly what Google's file contains.
 *
 * @param WP $wp Current request.
 */
function qm_google_verification_file( $wp ) {
	$name = qm_site()['verification']['google_file'];
	if ( '' === $name || $wp->request !== $name . '.html' ) {
		return;
	}
	status_header( 200 );
	header( 'Content-Type: text/html; charset=utf-8' );
	echo 'google-site-verification: ' . esc_html( $name ) . '.html';
	exit;
}
add_action( 'parse_request', 'qm_google_verification_file', 1 );
