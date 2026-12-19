<?php
/**
 * "Fonti e metodo" footer of a misura page: the date the measurements were checked (same wording
 * as the byline) + link to the method page.
 * The source list itself is written in the page Markdown (and recorded in content/sources.json).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_checked = qm_date_it( (string) get_post_meta( get_the_ID(), '_qm_checked', true ) );
$qm_method  = qm_page_by_slug( 'metodologia-e-fonti' );
if ( '' === $qm_checked && ! $qm_method ) {
	return;
}
?>
<aside class="qm-sources" aria-label="Fonti e metodo">
	<?php if ( '' !== $qm_checked ) : ?>
	<p>Misure controllate il <time datetime="<?php echo esc_attr( (string) get_post_meta( get_the_ID(), '_qm_checked', true ) ); ?>"><?php echo esc_html( $qm_checked ); ?></time></p>
	<?php endif; ?>
	<?php if ( $qm_method ) : ?>
	<p><a href="<?php echo esc_url( (string) get_permalink( $qm_method ) ); ?>">Come controlliamo le misure</a></p>
	<?php endif; ?>
</aside>
