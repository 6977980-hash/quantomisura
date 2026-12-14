<?php
/**
 * Core sitemap tweaks: pages only (no users, no taxonomies). Fine-tuning comes in Phase 3.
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
