<?php
/**
 * Ad slots. Phase 1: reserved, labelled boxes only (no ad code). Ad loading arrives in Phase 5.
 *
 * Every slot keeps a fixed min-height (set in main.css) so a late ad never shifts the layout,
 * carries the visible label "Pubblicità", and is never placed next to the tool's inputs.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

if ( ! defined( 'QM_ADS_ENABLED' ) ) {
	// Real AdSense code. Stays false until AdSense approval (Phase 5/6).
	define( 'QM_ADS_ENABLED', false );
}

if ( ! defined( 'QM_AD_PLACEHOLDERS' ) ) {
	// Show the empty reserved boxes while ads are off, so the layout can be checked.
	// Decide at launch QA (Phase 6) whether they stay visible before AdSense approval.
	define( 'QM_AD_PLACEHOLDERS', true );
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
 * HTML of one reserved ad slot ('' when slots are off or the position is unknown).
 *
 * @param string $position One of qm_ad_positions().
 * @return string
 */
function qm_ad_slot( $position ) {
	$positions = qm_ad_positions();
	if ( ! isset( $positions[ $position ] ) || ! ( QM_ADS_ENABLED || QM_AD_PLACEHOLDERS ) ) {
		return '';
	}
	return sprintf(
		'<div class="qm-ad qm-ad--%1$s" data-qm-ad="%2$s"><p class="qm-ad__label">Pubblicità</p><div class="qm-ad__unit"></div></div>',
		esc_attr( $positions[ $position ] ),
		esc_attr( $position )
	);
}
