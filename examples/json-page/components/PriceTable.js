/**
 * Loaded by name from the "directory" config the first time page.json asks for "PriceTable".
 * The page never imports this file itself.
 */
export default function PriceTable({ props, html }) {
  return html`
    <section>
      <h2>${props.title}</h2>
      <div class="plans">
        ${props.plans.map((plan) => html`
          <article class="plan">
            <h3>${plan.name}</h3>
            <p class="price">${plan.price}</p>
            <ul>${plan.features.map((feature) => html`<li>${feature}</li>`)}</ul>
          </article>
        `)}
      </div>
    </section>
  `;
}
