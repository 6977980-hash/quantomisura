<?php
/**
 * "Prossima domanda" box: the next logical page (front matter "next").
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_next = qm_page_by_slug( (string) get_post_meta( get_the_ID(), '_qm_next', true ) );
if ( ! $qm_next || get_the_ID() === $qm_next->ID ) {
	return;
}
?>
<aside class="qm-next" aria-labelledby="qm-next-label">
	<p class="qm-next__label" id="qm-next-label">Prossima domanda</p>
	<a class="qm-next__link" href="<?php echo esc_url( (string) get_permalink( $qm_next ) ); ?>"><?php echo esc_html( get_the_title( $qm_next ) ); ?> <span aria-hidden="true">→</span></a>
</aside>
