<?php
/**
 * Test-only (wp-env): point the content sync at the fixture pages.
 *
 * @package QuantoMisura
 */

add_filter(
	'qm_content_dir',
	static function () {
		return WP_CONTENT_DIR . '/qm-fixtures/pages';
	}
);
