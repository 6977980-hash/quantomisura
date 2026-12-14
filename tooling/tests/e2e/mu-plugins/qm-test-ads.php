<?php
/**
 * Test-only (wp-env): a request with the cookie qm_test_ads=1 gets fake AdSense/GA4 ids, so
 * tests/e2e/ads.spec.js can check the ad units, the CMP wiring and GA4-after-consent.
 * (Playwright answers every Google URL with a local stub; nothing reaches Google.)
 *
 * @package QuantoMisura
 */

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
