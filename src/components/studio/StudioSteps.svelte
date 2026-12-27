<script lang="ts">
  /** The three-step rail. Which step is open is said in words (aria-current), not only in colour. */
  interface Props {
    step: 1 | 2 | 3;
    labels: [string, string, string];
    /** Digits in the page's own numerals. */
    digits: string;
    label: string;
    /** Steps 2 and 3 need the catalog. */
    disabled: boolean;
    onstep: (n: 1 | 2 | 3) => void;
  }
  let { step, labels, digits, label, disabled, onstep }: Props = $props();
</script>

<ol class="steps" aria-label={label}>
  {#each labels as text, i (i)}
    {@const n = (i + 1) as 1 | 2 | 3}
    <li class:reached={n <= step}>
      <button type="button" aria-current={n === step ? 'step' : undefined} disabled={disabled && n > 1} onclick={() => onstep(n)}>
        <b>{digits[i]}</b><span>{text}</span>
      </button>
    </li>
  {/each}
</ol>

<style>
  .steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); list-style: none; margin: 0; padding: 0; max-inline-size: 34rem; }
  li { position: relative; }
  /* The line that joins each number to the next. */
  li:not(:last-child)::after {
    content: ''; position: absolute; inset-block-start: calc(var(--space-2xs) + 1rem); inset-inline: calc(50% + 1.5rem) calc(-50% + 1.5rem);
    border-block-start: 2px solid var(--control-edge);
  }
  button {
    display: grid; justify-items: center; gap: var(--space-3xs); inline-size: 100%; min-block-size: 2.75rem; padding: var(--space-2xs) 0;
    border: 0; background: none; color: var(--ink-soft); font: inherit; font-size: var(--step--1); font-weight: var(--weight-bold); cursor: pointer;
  }
  button:disabled { cursor: default; }
  b { display: grid; place-items: center; inline-size: 2rem; block-size: 2rem; border: 2px solid var(--control-edge); border-radius: var(--radius-pill); background: var(--surface); }
  .reached button { color: var(--ink); }
  .reached b { background: var(--structure); border-color: var(--structure); color: var(--on-structure); }
  [aria-current] span { text-decoration: underline; text-underline-offset: 0.35em; text-decoration-thickness: 2px; }
</style>
