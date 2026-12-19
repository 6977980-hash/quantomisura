<?php
/**
 * Byline under the H1 of a misura page: the real author from content/site.json (linked to the
 * page about them), the "updated" date (the same date as dateModified in the JSON-LD) and the
 * date the measurements were last checked against the sources (front matter "checked"), in one
 * line so the two dates are not confused (audit 2026-12-18, E-03).
 * Without an author name only the dates are shown (never an invented person).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_author = qm_site()['author'];
$qm_ymd    = substr( qm_modified_iso( (int) get_the_ID() ), 0, 10 );
$qm_date   = qm_date_it( $qm_ymd );
$qm_parts  = array();
if ( '' !== $qm_author['name'] ) {
	$qm_about   = qm_page_by_slug( $qm_author['page'] );
	$qm_name    = esc_html( $qm_author['name'] );
	$qm_parts[] = 'Di ' . ( $qm_about ? '<a href="' . esc_url( (string) get_permalink( $qm_about ) ) . '" rel="author">' . $qm_name . '</a>' : $qm_name );
}
if ( '' !== $qm_date ) {
	$qm_parts[] = 'Aggiornato il <time datetime="' . esc_attr( $qm_ymd ) . '">' . esc_html( $qm_date ) . '</time>';
}
$qm_checked_ymd = (string) get_post_meta( (int) get_the_ID(), '_qm_checked', true );
$qm_checked     = qm_date_it( $qm_checked_ymd );
if ( '' !== $qm_checked ) {
	$qm_parts[] = 'misure controllate il <time datetime="' . esc_attr( $qm_checked_ymd ) . '">' . esc_html( $qm_checked ) . '</time>';
}
if ( ! $qm_parts ) {
	return;
}
echo '<p class="qm-byline">' . implode( ' · ', $qm_parts ) . "</p>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- parts escaped above.
