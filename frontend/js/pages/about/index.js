import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
export function aboutPage() {
    return renderTemplate('pages/about/about-page',{car:icon('car',24),shield:icon('shield',24),pin:icon('pin',24),arrow:icon('arrow',17)});
}
