<?php
/**
 * Core sitemap (wp-sitemap.xml): pages only (no posts, users or taxonomies), with lastmod.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Remove the users and taxonomies sitemap providers.
 *
 * @param WP_Sitemaps_Provider|false $provider Provider instance.
 * @param string                     $name     Provider name.
 * @return WP_Sitemaps_Provider|false
 */
function qm_sitemap_providers( $provider, $name ) {
	return in_array( $name, array( 'users', 'taxonomies' ), true ) ? false : $provider;
}
add_filter( 'wp_sitemaps_add_provider', 'qm_sitemap_providers', 10, 2 );

/**
 * Only pages in the posts sitemap.
 *
 * @param array<string,WP_Post_Type> $post_types Post types.
 * @return array<string,WP_Post_Type>
 */
function qm_sitemap_post_types( $post_types ) {
	return array_intersect_key( $post_types, array( 'page' => true ) );
}
add_filter( 'wp_sitemaps_post_types', 'qm_sitemap_post_types' );

/**
 * Add lastmod to each page entry (front matter "checked" when newer than the post).
 *
 * @param array<string,string> $entry Sitemap entry.
 * @param WP_Post              $post  Page.
 * @return array<string,string>
 */
function qm_sitemap_entry( $entry, $post ) {
	$entry['lastmod'] = qm_modified_iso( $post->ID );
	return $entry;
}
add_filter( 'wp_sitemaps_posts_entry', 'qm_sitemap_entry', 10, 2 );
