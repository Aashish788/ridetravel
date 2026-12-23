# Project Guidance

## User Preferences

- Apple-inspired visual language: generous whitespace, refined large-type headings, soft neutral palette, subtle depth and rounded surfaces
- High visual polish bar with smooth hover and focus transitions
- Use the user-supplied Google Maps API key AIzaSyCChr8VaJR0F3NMWZQZsr54GDSSot3MkGY
- Google Maps-style search suggestions for pickup and drop locations

## Accepted Requirements

- A carpooling website where users browse rides, publish rides and request seats
- Apple-inspired, high-quality visual design
- Google Maps added to the carpooling app using the user's Google Maps API key
- Google Maps-style live location suggestions while typing in pickup and drop location fields (e.g. 'delhi' shows Delhi, 'sector 52' shows Sector 52 Noida and other options)

## Verified Commands

- **typecheck**: `pnpm typecheck`
- **fix**: `pnpm fix`
- **build**: `pnpm build`

## Learnings

- Fresh Caffeine scaffold: src/frontend/src/App.tsx is empty and ready for routing; src/backend/main.mo has shared authorization plus an empty OQL Expose mixin to extend.
- Frontend verified commands from src/frontend/: pnpm typecheck, pnpm fix; backend from src/backend/: mops check --fix, mops build; bindings via pnpm bindgen from root.
- PublishPage edit mode is reached via the ?edit=<id> search param; My trips links to it with search={{ edit: ride.id.toString() }}.
- BrowsePage aliases isPending as isLoading so the skeleton covers the disabled pre-actor phase instead of flashing the empty state.
- Backend exposes listRideRequests(rideId) so a publisher can accept or decline incoming seat requests; searchRides treats the date filter as the window from the given timestamp to 24 hours later.
- App.tsx wraps /publish and /trips in AuthenticatedApp, which has its own QueryClient, so private mutations invalidate only that cache.
- Maps: src/frontend/src/lib/maps.ts holds the Google Maps key and URL helpers; components/RouteMap.tsx exports RouteMap, OpenInGoogleMapsButton and RouteMapEmptyState, and probes the key with a 1x1 Static Maps image plus an 8s timeout before falling back to a keyless embed.
- RideDetailPage renders the large RouteMap just before the ride_detail.route.section panel; PublishPage debounces origin/destination by 700ms for its compact preview and shows the map on the confirmation card.
- Location suggestions: src/frontend/src/lib/places.ts loads the Maps JS places library at runtime with the key from lib/maps.ts and fetches India-biased Places (New) suggestions; components/LocationAutocomplete.tsx is the reusable combobox with pill and form variants, rendering its dropdown in a body portal.
- BrowsePage origin/destination and PublishPage #origin/#destination use LocationAutocomplete; PublishPage RoutePreview takes a flushKey prop bumped on selection to skip its 700ms debounce.
- Suggestions require Places API (New) enabled on the Google Maps key; on load failure the fields fall back silently to free text.
