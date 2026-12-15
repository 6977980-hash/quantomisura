<?php
/**
 * Ads, consent (CMP) and GA4 (SPEC §5).
 *
 * How it fits together:
 * - Nothing third-party loads until a publisher id is set in qm_ad_config() ('client').
 * - With a publisher id: <meta name="google-adsense-account"> (site verification),
 *   assets/js/ads.js loads the AdSense tag on first interaction or idle (fallback 3 s). That tag
 *   also delivers Google's certified CMP (AdSense > Privacy & messaging, EU consent message),
 *   which runs the IAB TCF v2.2 API. AdSense itself reads the TCF consent before serving
 *   (personalised, non-personalised or limited ads, per Google's rules).
 * - GA4 (if 'ga4' is set) loads only after the CMP reports consent for storage (TCF purpose 1)
 *   and for Google (vendor 755), or when GDPR does not apply to the visitor.
 * - The footer gets a "Preferenze privacy" button that re-opens the consent message.
 * - Real ad units (<ins class="adsbygoogle">) appear only when QM_ADS_ENABLED is true and the
 *   slot has an id. Until then nothing is shown (QM_AD_PLACEHOLDERS true shows empty boxes).
 *
 * Every slot keeps a fixed min-height (main.css) so a late ad never shifts the layout,
 * carries the visible label "Pubblicità", and is never placed next to the tool's inputs.
 * Vignette and other full-screen formats are switched off in AdSense (auto ads: anchor only).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

if ( ! defined( 'QM_ADS_ENABLED' ) ) {
	// Real ad units. Stays false until AdSense approves the site (Phase 6).
	define( 'QM_ADS_ENABLED', false );
}

if ( ! defined( 'QM_AD_PLACEHOLDERS' ) ) {
	// Empty reserved boxes while ads are off. Off since launch (Phase 6): no grey "Pubblicità"
	// boxes for visitors or the AdSense review. Live units still reserve their space (min-height).
	define( 'QM_AD_PLACEHOLDERS', false );
}

/**
 * Publisher, slot and analytics ids. Public values (they appear in every page's HTML anyway).
 * Fill them in when Ali has them; invalid values are ignored.
 *
 * @return array{client:string,ga4:string,ads:bool,slots:array<string,string>}
 */
function qm_ad_config() {
	$config = array(
		// AdSense publisher id, e.g. ca-pub-1234567890123456.
		'client' => '',
		// GA4 measurement id, e.g. G-ABC123DEF4.
		'ga4'    => '',
		'ads'    => (bool) QM_ADS_ENABLED,
		// Ad unit ids (AdSense > Ads > By ad unit), digits only.
		'slots'  => array(
			'after-tool' => '',
			'in-content' => '',
			'home'       => '',
			'sidebar'    => '',
		),
	);
	$config = (array) apply_filters( 'qm_ad_config', $config );

	$client = (string) ( $config['client'] ?? '' );
	$ga4    = (string) ( $config['ga4'] ?? '' );
	$slots  = array();
	foreach ( (array) ( $config['slots'] ?? array() ) as $position => $id ) {
		$slots[ (string) $position ] = preg_match( '/^\d{6,12}$/', (string) $id ) ? (string) $id : '';
	}
	return array(
		'client' => preg_match( '/^ca-pub-\d{16}$/', $client ) ? $client : '',
		'ga4'    => preg_match( '/^G-[A-Z0-9]{4,12}$/', $ga4 ) ? $ga4 : '',
		'ads'    => ! empty( $config['ads'] ),
		'slots'  => $slots,
	);
}

/**
 * True when the AdSense tag + CMP run on the site (a valid publisher id is set).
 *
 * @return bool
 */
function qm_consent_enabled() {
	return '' !== qm_ad_config()['client'];
}

/**
 * Slot positions and their CSS modifier. Max 3 per page: after-tool, in-content, sidebar.
 *
 * @return array<string,string>
 */
function qm_ad_positions() {
	return array(
		'after-tool' => 'content',
		'in-content' => 'content',
		'home'       => 'content',
		'sidebar'    => 'sidebar',
	);
}

/**
 * HTML of one ad slot ('' when slots are off or the position is unknown).
 * A real unit when ads are enabled and the slot has an id, else the reserved empty box.
 *
 * @param string $position One of qm_ad_positions().
 * @return string
 */
function qm_ad_slot( $position ) {
	$positions = qm_ad_positions();
	if ( ! isset( $positions[ $position ] ) ) {
		return '';
	}
	$config = qm_ad_config();
	$slot   = $config['slots'][ $position ] ?? '';
	$live   = $config['ads'] && '' !== $config['client'] && '' !== $slot;
	if ( ! $live && ! QM_AD_PLACEHOLDERS ) {
		return '';
	}

	$unit = '<div class="qm-ad__unit"></div>';
	if ( $live ) {
		$unit = sprintf(
			'<ins class="adsbygoogle qm-ad__unit" data-ad-client="%1$s" data-ad-slot="%2$s" data-ad-format="%3$s"%4$s></ins>',
			esc_attr( $config['client'] ),
			esc_attr( $slot ),
			'sidebar' === $position ? 'vertical' : 'auto',
			'sidebar' === $position ? '' : ' data-full-width-responsive="true"'
		);
	}
	return sprintf(
		'<div class="qm-ad qm-ad--%1$s" data-qm-ad="%2$s"><p class="qm-ad__label">Pubblicità</p>%3$s</div>',
		esc_attr( $positions[ $position ] ),
		esc_attr( $position ),
		$unit
	);
}

/**
 * Site verification tag for AdSense (no script, no request).
 */
function qm_adsense_meta() {
	$client = qm_ad_config()['client'];
	if ( '' !== $client ) {
		printf( '<meta name="google-adsense-account" content="%s">' . "\n", esc_attr( $client ) );
	}
}
add_action( 'wp_head', 'qm_adsense_meta', 2 );

/**
 * Settings for ads.js (inline JSON) and the module itself. Only when a publisher id is set.
 */
function qm_ads_enqueue() {
	if ( is_admin() || ! qm_consent_enabled() || ! function_exists( 'wp_enqueue_script_module' ) ) {
		return;
	}
	wp_enqueue_script_module( 'qm-ads', qm_asset_url( 'assets/js/ads.js' ), array(), null );
}
add_action( 'wp_enqueue_scripts', 'qm_ads_enqueue' );

/**
 * Inline settings read by ads.js.
 */
function qm_ads_settings() {
	if ( is_admin() || ! qm_consent_enabled() ) {
		return;
	}
	$config   = qm_ad_config();
	$settings = array(
		'client' => $config['client'],
		'ga4'    => $config['ga4'],
	);
	$json     = (string) wp_json_encode( $settings, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES );
	echo '<script type="application/json" id="qm-ads-config">' . $json . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with < > & hex-escaped.
}
add_action( 'wp_footer', 'qm_ads_settings', 5 );

/**
 * Footer button that re-opens the consent message ('' when the CMP is off).
 *
 * @return string
 */
function qm_privacy_choices_button() {
	if ( ! qm_consent_enabled() ) {
		return '';
	}
	return '<button type="button" class="qm-footer__privacy" data-qm-privacy>Preferenze privacy</button>';
}
