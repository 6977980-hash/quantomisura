<?php
/**
 * Test-only (wp-env): point the content sync at the fixture pages, or at the real content
 * (content/pages in the theme) when the option qm_test_content is "real" (tests/bin/env-content.js).
 *
 * @package QuantoMisura
 */

add_filter(
	'qm_content_dir',
	static function ( $dir ) {
		return 'real' === get_option( 'qm_test_content' ) ? $dir : WP_CONTENT_DIR . '/qm-fixtures/pages';
	}
);
