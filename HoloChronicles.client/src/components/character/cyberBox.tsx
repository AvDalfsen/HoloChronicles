/**
 * Whether cybernetics raise a skill or characteristic: an orange box when they do. It only reflects the character's
 * implants and never changes on a click.
 */
export function CyberBox({ name, ranks }: { name: string; ranks: number }) {
    const text = ranks > 0 ? `${name}: +${ranks} from cybernetics` : `${name}: no cybernetic bonus`;
    return <span role="img" aria-label={text} title={text} className={ranks > 0 ? 'cyber-box cyber-box-on' : 'cyber-box'} />;
}
