/**
 * # The confirm page's guard against a post made before hydration
 *
 * Continue posts the page's form. Once the page has hydrated, `enhance` makes that post. Before then the browser would make it itself, and in a document whose scripts are still starting, the router's start can cancel the navigation that follows the post after the action has spent the link, leaving the browser on the page. In a document whose scripts never start, though, the browser's own post is the only way on.
 *
 * The link's token is in its fragment, which the server never receives. On every submit of a guarded form the script first fills each empty field marked {@link FRAGMENT_FIELD_ATTRIBUTE} with the fragment parameter of the field's name, so the post carries the token whether `enhance` or the browser makes it. A submit it lets through also takes the fragment off the address, which the browser would otherwise carry to the page the post leads to. Without JavaScript nothing fills the field.
 *
 * The guard is a script the server writes into the page's head, so it runs before the page's own scripts and whether or not they load. It cancels the submit of a form marked {@link GUARDED_FORM_ATTRIBUTE} until the form is marked {@link HYDRATED_FORM_ATTRIBUTE}, unless the page's start has failed first: a script or module preload that did not load, or a rejection nothing handled, which is how SvelteKit's start ends when the bundle fails to load or to hydrate. After such a failure the browser's own post goes through. Without JavaScript the guard does not run, and the form posts.
 */

/** The attribute that marks a form whose submit the guard holds back until hydration. */
export const GUARDED_FORM_ATTRIBUTE = 'data-submit-guard';

/** The attribute the page sets on a guarded form once it has hydrated, which ends the guard for that form. */
export const HYDRATED_FORM_ATTRIBUTE = 'data-hydrated';

/** The attribute that marks a field the script fills from the fragment parameter of the field's name when the field is empty. */
export const FRAGMENT_FIELD_ATTRIBUTE = 'data-from-fragment';

/** The guard's source, a self-contained script that reads no module scope. */
export const EARLY_SUBMIT_GUARD_SOURCE = `(function () {
  var failed = false;
  function fail() { failed = true; }
  window.addEventListener('unhandledrejection', fail);
  window.addEventListener('error', function (event) {
    var target = event.target;
    if (target && (target.tagName === 'SCRIPT' || (target.tagName === 'LINK' && target.rel === 'modulepreload'))) fail();
  }, true);
  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || !form.hasAttribute || !form.hasAttribute('${GUARDED_FORM_ATTRIBUTE}')) return;
    var fragment = new URLSearchParams(location.hash.slice(1));
    form.querySelectorAll('[${FRAGMENT_FIELD_ATTRIBUTE}]').forEach(function (field) {
      if (!field.value) field.value = fragment.get(field.name) || '';
    });
    if (!failed && !form.hasAttribute('${HYDRATED_FORM_ATTRIBUTE}')) return event.preventDefault();
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  }, true);
})();`;

/** The guard as the `<script>` element the page writes into its head. */
export const EARLY_SUBMIT_GUARD_SCRIPT = `<script>${EARLY_SUBMIT_GUARD_SOURCE}</${'script'}>`;
