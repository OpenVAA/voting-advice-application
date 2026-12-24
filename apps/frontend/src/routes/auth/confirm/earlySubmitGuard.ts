/**
 * # The confirm page's guard against a post made before hydration
 *
 * Continue posts the page's form. Once the page has hydrated, `enhance` makes that post. Before then the browser would make it itself, and in a document whose scripts are still starting, the router's start can cancel the navigation that follows the post after the action has spent the link, leaving the browser on the page. In a document whose scripts never start, though, the browser's own post is the only way on.
 *
 * The guard is a script the server writes into the page's head, so it runs before the page's own scripts and whether or not they load. It cancels the submit of a form marked {@link GUARDED_FORM_ATTRIBUTE} until the form is marked {@link HYDRATED_FORM_ATTRIBUTE}, unless the page's start has failed first: a script or module preload that did not load, or a rejection nothing handled, which is how SvelteKit's start ends when the bundle fails to load or to hydrate. After such a failure the browser's own post goes through. Without JavaScript the guard does not run, and the form posts.
 */

/** The attribute that marks a form whose submit the guard holds back until hydration. */
export const GUARDED_FORM_ATTRIBUTE = 'data-submit-guard';

/** The attribute the page sets on a guarded form once it has hydrated, which ends the guard for that form. */
export const HYDRATED_FORM_ATTRIBUTE = 'data-hydrated';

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
    if (failed || !form || !form.hasAttribute || !form.hasAttribute('${GUARDED_FORM_ATTRIBUTE}')) return;
    if (!form.hasAttribute('${HYDRATED_FORM_ATTRIBUTE}')) event.preventDefault();
  }, true);
})();`;

/** The guard as the `<script>` element the page writes into its head. */
export const EARLY_SUBMIT_GUARD_SCRIPT = `<script>${EARLY_SUBMIT_GUARD_SOURCE}</${'script'}>`;
