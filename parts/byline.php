<?php
/**
 * Byline under the H1 of a misura page: the real author from content/site.json (linked to the
 * page about them) and the "updated" date, the same date as dateModified in the JSON-LD.
 * Without an author name only the date is shown (never an invented person).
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
if ( ! $qm_parts ) {
	return;
}
echo '<p class="qm-byline">' . implode( ' · ', $qm_parts ) . "</p>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- parts escaped above.
