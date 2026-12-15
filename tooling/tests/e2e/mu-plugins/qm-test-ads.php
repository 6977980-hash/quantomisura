<?php
/**
 * Test-only (wp-env): a request with the cookie qm_test_ads=1 gets fake AdSense/GA4 ids, so
 * tests/e2e/ads.spec.js can check the ad units, the CMP wiring and GA4-after-consent.
 * (Playwright answers every Google URL with a local stub; nothing reaches Google.)
 * It also shows the empty ad boxes unless the cookie qm_test_placeholders=0 is set.
 *
 * @package QuantoMisura
 */

// The theme hides the empty ad boxes by default (launch setting). Tests keep them visible so the
// layout checks can see where the slots go; the cookie qm_test_placeholders=0 gives the live default.
if ( ! defined( 'QM_AD_PLACEHOLDERS' ) ) {
	define( 'QM_AD_PLACEHOLDERS', ! ( isset( $_COOKIE['qm_test_placeholders'] ) && '0' === $_COOKIE['qm_test_placeholders'] ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- test-only, strict compare.
}

add_filter(
	'qm_ad_config',
	static function ( $config ) {
		if ( ! isset( $_COOKIE['qm_test_ads'] ) || '1' !== $_COOKIE['qm_test_ads'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- test-only, strict compare.
			return $config;
		}
		return array(
			'client' => 'ca-pub-0000000000000000',
			'ga4'    => 'G-TEST1234',
			'ads'    => true,
			'slots'  => array(
				'after-tool' => '1111111111',
				'in-content' => '2222222222',
				'home'       => '3333333333',
				'sidebar'    => '4444444444',
			),
		);
	}
);
