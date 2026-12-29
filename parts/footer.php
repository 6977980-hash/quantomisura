<?php
/**
 * Site footer (trust + legal links, disclaimer) and document end.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_footer_pages = qm_footer_pages();
?>
<footer class="qm-footer">
	<div class="qm-wrap qm-footer__in">
		<div class="qm-footer__about">
			<a class="qm-brand qm-brand--footer" href="<?php echo esc_url( home_url( '/' ) ); ?>">
				<?php echo qm_logo_svg(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>
				<span class="qm-brand__name">Quanto<strong>Misura</strong></span>
			</a>
			<p>Misure standard per la casa, con le fonti di ogni misura e lo strumento «Ci sta?».</p>
			<p class="qm-footer__note">Le misure sono indicative: controlla sempre le misure reali del prodotto e del tuo spazio prima di comprare.</p>
		</div>
		<?php if ( $qm_footer_pages ) : ?>
		<nav class="qm-footer__nav" aria-label="Informazioni">
			<ul>
				<?php foreach ( $qm_footer_pages as $qm_footer_page ) : ?>
				<li><a href="<?php echo esc_url( (string) get_permalink( $qm_footer_page ) ); ?>"><?php echo esc_html( get_the_title( $qm_footer_page ) ); ?></a></li>
				<?php endforeach; ?>
			</ul>
		</nav>
		<?php endif; ?>
		<?php echo qm_privacy_choices_button(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static markup. ?>
		<p class="qm-footer__copy">© <?php echo esc_html( qm_current_year() ); ?> QuantoMisura</p>
	</div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
