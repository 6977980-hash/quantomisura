<?php
/**
 * Grid of page cards (title + meta description). Args: pages (WP_Post[]), title, heading_id.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_args  = isset( $args ) && is_array( $args ) ? $args : array();
$qm_pages = $qm_args['pages'] ?? array();
if ( ! $qm_pages ) {
	return;
}
$qm_heading_id = sanitize_html_class( $qm_args['heading_id'] ?? 'elenco' );
?>
<section class="qm-section" aria-labelledby="<?php echo esc_attr( $qm_heading_id ); ?>">
	<h2 id="<?php echo esc_attr( $qm_heading_id ); ?>"><?php echo esc_html( $qm_args['title'] ?? '' ); ?></h2>
	<ul class="qm-cards">
		<?php foreach ( $qm_pages as $qm_card ) : ?>
			<?php $qm_card_text = (string) get_post_meta( $qm_card->ID, '_qm_description', true ); ?>
		<li class="qm-card">
			<a class="qm-card__link" href="<?php echo esc_url( (string) get_permalink( $qm_card ) ); ?>"><?php echo esc_html( get_the_title( $qm_card ) ); ?></a>
			<?php if ( '' !== $qm_card_text ) : ?>
			<p class="qm-card__text"><?php echo esc_html( $qm_card_text ); ?></p>
			<?php endif; ?>
		</li>
		<?php endforeach; ?>
	</ul>
</section>
