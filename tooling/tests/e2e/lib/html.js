// Shared html-validate setup for the e2e specs.
import { HtmlValidate } from 'html-validate';

export const htmlvalidate = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: {
    // WordPress core markup we do not control in Phase 0.
    'no-inline-style': 'off',
    'void-style': 'off',
    'no-trailing-whitespace': 'off',
    'attribute-boolean-style': 'off',
    'attribute-empty-style': 'off',
    'long-title': 'off',
    'attr-quotes': 'off', // core prints single-quoted attributes (e.g. meta robots); valid HTML.
  },
});

// Text WordPress prints when PHP emits warnings/notices with WP_DEBUG_DISPLAY on.
export const PHP_ERROR = /(Fatal error|Warning|Notice|Deprecated|Parse error)<\/b>:|PHP (Warning|Notice|Deprecated|Fatal)/;
