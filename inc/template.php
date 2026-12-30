<?php
/**
 * Template helpers: page lookups, navigation, breadcrumbs, content assembly, Italian dates.
 *
 * Templates stay thin; the logic they share lives here.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_TPL_MISURA = 'templates/page-misura.php';
const QM_TPL_HUB    = 'templates/page-hub.php';
const QM_TPL_LEGAL  = 'templates/page-legal.php';

/**
 * Published page by slug (top-level pages only, which is all this site has).
 *
 * @param string $slug Page slug.
 * @return WP_Post|null
 */
function qm_page_by_slug( $slug ) {
	if ( '' === $slug ) {
		return null;
	}
	$page = get_page_by_path( $slug, OBJECT, 'page' );
	return ( $page instanceof WP_Post && 'publish' === $page->post_status ) ? $page : null;
}

/**
 * Published pages that use a given template, in menu order.
 *
 * @param string $template Template file, e.g. QM_TPL_HUB.
 * @param int    $limit    Max pages (-1 = all).
 * @return array<int,WP_Post>
 */
function qm_pages_with_template( $template, $limit = -1 ) {
	static $cache = array();
	$key          = $template . '|' . $limit;
	if ( ! isset( $cache[ $key ] ) ) {
		$cache[ $key ] = get_posts(
			array(
				'post_type'      => 'page',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'orderby'        => array(
					'menu_order' => 'ASC',
					'title'      => 'ASC',
				),
				'meta_key'       => '_wp_page_template', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small site, cached by LiteSpeed.
				'meta_value'     => $template, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- small site, cached by LiteSpeed.
			)
		);
	}
	return $cache[ $key ];
}

/**
 * Pages that belong to a hub (front matter "parent"), in menu order.
 *
 * @param string $hub_slug Hub page slug.
 * @return array<int,WP_Post>
 */
function qm_hub_children( $hub_slug ) {
	if ( '' === $hub_slug ) {
		return array();
	}
	return get_posts(
		array(
			'post_type'      => 'page',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'orderby'        => array(
				'menu_order' => 'ASC',
				'title'      => 'ASC',
			),
			'meta_key'       => '_qm_parent', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small site, cached by LiteSpeed.
			'meta_value'     => $hub_slug, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- small site, cached by LiteSpeed.
		)
	);
}

/**
 * Hub page of the current page (itself when the current page is a hub).
 *
 * @return WP_Post|null
 */
function qm_current_hub() {
	if ( ! is_page() ) {
		return null;
	}
	$id = get_queried_object_id();
	if ( QM_TPL_HUB === get_page_template_slug( $id ) ) {
		$post = get_post( $id );
		return $post instanceof WP_Post ? $post : null;
	}
	return qm_page_by_slug( (string) get_post_meta( $id, '_qm_parent', true ) );
}

/**
 * Pages from a comma-separated meta value of slugs (missing pages skipped).
 *
 * @param int    $post_id Page ID.
 * @param string $key     Meta key.
 * @return array<int,WP_Post>
 */
function qm_pages_from_meta( $post_id, $key ) {
	$pages = array();
	foreach ( explode( ',', (string) get_post_meta( $post_id, $key, true ) ) as $slug ) {
		$page = qm_page_by_slug( trim( $slug ) );
		if ( $page && $page->ID !== $post_id ) {
			$pages[] = $page;
		}
	}
	return $pages;
}

/**
 * Breadcrumb trail for the current request: Home > [hub] > page.
 *
 * @return array<int,array{label:string,url:string}> Last item is the current page (url '').
 */
function qm_breadcrumbs() {
	if ( is_front_page() ) {
		return array();
	}
	$trail = array(
		array(
			'label' => 'Home',
			'url'   => home_url( '/' ),
		),
	);
	if ( is_page() ) {
		$id  = get_queried_object_id();
		$hub = qm_current_hub();
		if ( $hub && $hub->ID !== $id ) {
			$trail[] = array(
				'label' => get_the_title( $hub ),
				'url'   => (string) get_permalink( $hub ),
			);
		}
		$trail[] = array(
			'label' => get_the_title( $id ),
			'url'   => '',
		);
	} elseif ( is_404() ) {
		$trail[] = array(
			'label' => 'Pagina non trovata',
			'url'   => '',
		);
	}
	return count( $trail ) > 1 ? $trail : array();
}

/**
 * Pages linked in the footer (legal and trust pages).
 *
 * @return array<int,WP_Post>
 */
function qm_footer_pages() {
	return qm_pages_with_template( QM_TPL_LEGAL );
}

/**
 * "15 dicembre 2026" from "2026-12-15" (independent of the WordPress locale).
 *
 * @param string $ymd Date as YYYY-MM-DD.
 * @return string '' when the date is invalid.
 */
function qm_date_it( $ymd ) {
	if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $ymd, $m ) || ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
		return '';
	}
	$months = array( 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre' );
	return (int) $m[3] . ' ' . $months[ (int) $m[2] - 1 ] . ' ' . $m[1];
}

/**
 * The current post's content, filtered, with tables made scrollable on small screens.
 *
 * @return string
 */
function qm_get_content() {
	$html = (string) apply_filters( 'the_content', get_the_content() ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- core hook.
	// Each table gets a focusable, labelled scroll box (keyboard users can scroll wide tables).
	$count = 0;
	$html  = (string) preg_replace_callback(
		'#<table[\s>]#',
		static function ( $m ) use ( &$count ) {
			++$count;
			return '<section class="qm-table" aria-label="Tabella ' . $count . '" tabindex="0">' . $m[0];
		},
		$html
	);
	return str_replace( '</table>', '</table></section>', $html );
}

/**
 * Pattern for a content marker such as <!-- qm:tool -->, also when wpautop wrapped it in <p>.
 *
 * @param string $name Marker name.
 * @return string
 */
function qm_marker_pattern( $name ) {
	return '#(?:<p>\s*)?<!--\s*qm:' . preg_quote( $name, '#' ) . '\s*-->(?:\s*</p>)?#';
}

/**
 * Put the tool and the in-content ad into a "misura" page body.
 *
 * Markers in the Markdown decide the place: <!-- qm:tool --> (tool + ad slot 1 below it) and
 * <!-- qm:ad --> (ad slot 2). Without markers: tool after the first table (or first paragraph),
 * ad slot 2 before the middle H2 (only when the page has 3+ H2s).
 *
 * @param string $html    Page body HTML.
 * @param string $tool    Tool HTML.
 * @param string $ad_tool Ad slot 1 HTML (below the tool).
 * @param string $ad_mid  Ad slot 2 HTML.
 * @return string
 */
function qm_assemble_misura( $html, $tool, $ad_tool, $ad_mid ) {
	$tool_block = $tool . $ad_tool;

	if ( preg_match( qm_marker_pattern( 'tool' ), $html ) ) {
		$html = (string) preg_replace( qm_marker_pattern( 'tool' ), qm_preg_literal( $tool_block ), $html, 1 );
	} else {
		$anchor = str_contains( $html, '</table></section>' ) ? '</table></section>' : '</p>';
		$pos    = strpos( $html, $anchor );
		$html   = false === $pos
			? $tool_block . $html
			: substr_replace( $html, $anchor . $tool_block, $pos, strlen( $anchor ) );
	}

	if ( preg_match( qm_marker_pattern( 'ad' ), $html ) ) {
		$html = (string) preg_replace( qm_marker_pattern( 'ad' ), qm_preg_literal( $ad_mid ), $html, 1 );
	} elseif ( '' !== $ad_mid && preg_match_all( '#<h2(?![^>]*qm-tool__title)[\s>]#', $html, $h2s, PREG_OFFSET_CAPTURE ) >= 3 ) {
		$middle = $h2s[0][ intdiv( count( $h2s[0] ), 2 ) ][1];
		$html   = substr_replace( $html, $ad_mid, $middle, 0 );
	}

	// Leftover markers (e.g. a second qm:ad) must not reach the page.
	return (string) preg_replace( '#(?:<p>\s*)?<!--\s*qm:[a-z-]+\s*-->(?:\s*</p>)?#', '', $html );
}

/**
 * Size-chart figure of a misura page (front matter image + image_alt): replaces the
 * <!-- qm:chart --> marker, else goes right after the first table. Width/height attributes
 * reserve the space (no layout shift). On desktop the chart is the LCP element, so it loads
 * eagerly with high priority (lazily when the page puts it below the tool); srcset offers the 600/900 px variants made by tooling/scripts/charts.js.
 *
 * @param string $html    Page content HTML.
 * @param int    $post_id Page ID.
 * @return string
 */
function qm_insert_chart( $html, $post_id ) {
	$path = (string) get_post_meta( $post_id, '_qm_image', true );
	$alt  = (string) get_post_meta( $post_id, '_qm_image_alt', true );
	$file = QM_DIR . '/' . $path;
	$size = '' !== $path && '' !== $alt && is_readable( $file ) ? wp_getimagesize( $file ) : false;
	if ( ! $size ) {
		return (string) preg_replace( '#(?:<p>\s*)?<!--\s*qm:chart\s*-->(?:\s*</p>)?#', '', $html );
	}
	$srcset = array();
	foreach ( array( 600, 900 ) as $width ) {
		$variant = (string) preg_replace( '#\.webp$#', '-' . $width . '.webp', $path );
		if ( $variant !== $path && $width < (int) $size[0] && is_readable( QM_DIR . '/' . $variant ) ) {
			$srcset[] = esc_url( qm_asset_url( $variant ) ) . ' ' . $width . 'w';
		}
	}
	$responsive = '';
	if ( $srcset ) {
		$srcset[]   = esc_url( qm_asset_url( $path ) ) . ' ' . (int) $size[0] . 'w';
		$responsive = sprintf( ' srcset="%s" sizes="(min-width: 47em) 704px, calc(100vw - 2rem)"', implode( ', ', $srcset ) );
	}
	// Below the tool the chart is far down the page: it must not compete with the first screen.
	$chart_at = preg_match( qm_marker_pattern( 'chart' ), $html, $m, PREG_OFFSET_CAPTURE ) ? $m[0][1] : 0;
	$tool_at  = preg_match( qm_marker_pattern( 'tool' ), $html, $m, PREG_OFFSET_CAPTURE ) ? $m[0][1] : PHP_INT_MAX;
	$loading  = $chart_at > $tool_at ? 'loading="lazy"' : 'fetchpriority="high"';
	$figure   = sprintf(
		'<figure class="qm-chart"><img src="%1$s"%2$s width="%3$d" height="%4$d" alt="%5$s" %6$s decoding="async"></figure>',
		esc_url( qm_asset_url( $path ) ),
		$responsive,
		(int) $size[0],
		(int) $size[1],
		esc_attr( $alt ),
		$loading
	);
	if ( preg_match( qm_marker_pattern( 'chart' ), $html ) ) {
		return (string) preg_replace( qm_marker_pattern( 'chart' ), qm_preg_literal( $figure ), $html, 1 );
	}
	$pos = strpos( $html, '</table></section>' );
	return false === $pos ? $html : substr_replace( $html, '</table></section>' . $figure, $pos, strlen( '</table></section>' ) );
}

/**
 * Escape a replacement string for preg_replace (no backreferences).
 *
 * @param string $text Replacement text.
 * @return string
 */
function qm_preg_literal( $text ) {
	return str_replace( array( '\\', '$' ), array( '\\\\', '\\$' ), $text );
}

/**
 * Inline SVG of the logo mark (decorative; the brand name is real text next to it).
 *
 * @return string
 */
function qm_logo_svg() {
	return '<svg class="qm-brand__mark" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
		. '<rect width="32" height="32" rx="8" fill="#0b4f8a"/>'
		. '<rect x="5" y="19" width="22" height="7" rx="1.5" fill="#f2b134"/>'
		. '<path d="M9 19v3.5M13 19v2M17 19v3.5M21 19v2M25 19v3.5" stroke="#0b4f8a" stroke-width="1.5"/>'
		. '<path d="M8 13.5 16 7l8 6.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
		. '</svg>';
}

/**
 * SVG favicon (no extra PNG/ICO files). Skipped when a Site Icon is set in WordPress.
 */
function qm_favicon() {
	if ( has_site_icon() ) {
		return;
	}
	printf( '<link rel="icon" href="%s" type="image/svg+xml">' . "\n", esc_url( qm_asset_url( 'assets/img/favicon.svg' ) ) );
}
add_action( 'wp_head', 'qm_favicon', 9 );
