<?php
/**
 * SEO tags. Phase 0: meta description only. Full SEO (canonical, OG/Twitter, robots) is Phase 3.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Meta description for the current request ('' when none).
 *
 * @return string
 */
function qm_meta_description() {
	$description = '';
	if ( is_singular() ) {
		$description = (string) get_post_meta( get_queried_object_id(), '_qm_description', true );
	}
	if ( '' === $description && ( is_front_page() || is_home() ) ) {
		$description = (string) get_bloginfo( 'description' );
	}
	return trim( $description );
}

/**
 * Print the meta description tag.
 */
function qm_print_meta_description() {
	$description = qm_meta_description();
	if ( '' !== $description ) {
		printf( '<meta name="description" content="%s">' . "\n", esc_attr( $description ) );
	}
}
add_action( 'wp_head', 'qm_print_meta_description', 1 );
