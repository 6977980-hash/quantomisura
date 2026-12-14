<?php
/**
 * Small helpers shared by the theme.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Theme version from the style.css header.
 *
 * @return string
 */
function qm_theme_version() {
	static $version = null;
	if ( null === $version ) {
		$version = (string) wp_get_theme( get_template() )->get( 'Version' );
	}
	return $version;
}

/**
 * URL of a theme asset with a content-hash version (cache busting without ?ver= noise).
 *
 * @param string $path Path relative to the theme root, e.g. "assets/js/tool.js".
 * @return string
 */
function qm_asset_url( $path ) {
	$path = ltrim( $path, '/' );
	$file = QM_DIR . '/' . $path;
	$url  = QM_URI . '/' . $path;
	if ( is_readable( $file ) ) {
		$url = add_query_arg( 'v', substr( (string) md5_file( $file ), 0, 8 ), $url );
	}
	return $url;
}

/**
 * Read a theme file (used to inline small CSS). Returns '' when missing.
 *
 * @param string $path Path relative to the theme root.
 * @return string
 */
function qm_read_file( $path ) {
	$file = QM_DIR . '/' . ltrim( $path, '/' );
	if ( ! is_readable( $file ) ) {
		return '';
	}
	$contents = file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local theme file.
	return false === $contents ? '' : $contents;
}
