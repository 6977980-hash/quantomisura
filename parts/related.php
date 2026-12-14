<?php
/**
 * "Misure correlate": related pages (front matter "related").
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_related = qm_pages_from_meta( (int) get_the_ID(), '_qm_related' );
if ( ! $qm_related ) {
	return;
}
?>
<section class="qm-related" aria-labelledby="qm-related-title">
	<h2 id="qm-related-title">Misure correlate</h2>
	<ul class="qm-chips">
		<?php foreach ( $qm_related as $qm_rel ) : ?>
		<li><a href="<?php echo esc_url( (string) get_permalink( $qm_rel ) ); ?>"><?php echo esc_html( get_the_title( $qm_rel ) ); ?></a></li>
		<?php endforeach; ?>
	</ul>
</section>
