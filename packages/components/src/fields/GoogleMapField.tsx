import { forwardRef, useState, useEffect, useCallback, useMemo, useRef, type ForwardedRef, type ReactNode } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { numericKeyboard } from '../internal/numericKeyboard';
// NOTE: no `import './google-maps.d.ts'` here. Ambient declarations apply via
// tsconfig `include`; importing a .d.ts as a module makes bundlers try to
// parse it as runtime code, which fails the build.

// Import Google Maps components (peer dependency)
// Users must install @react-google-maps/api
import { GoogleMap, Marker, useJsApiLoader } from '@react-google-maps/api';
import { Autocomplete } from '@react-google-maps/api';

export interface MapCoordinates {
  lat: number;
  lng: number;
  address?: string;
}

// Default map center (New York)
const defaultCenter = { lat: 40.7128, lng: -74.006 };

// Map container style
const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

// One array for every load: a new one each render makes the loader reload.
const LIBRARIES: 'places'[] = ['places'];

/**
 * The key from a build-time environment variable, for bundlers that replace
 * `process.env.REACT_APP_…` (Create React App, webpack's DefinePlugin). Read
 * inside a `try`: Vite and most modern bundlers define no `process` in the
 * browser, and reading it during render threw a ReferenceError that took the
 * form down whenever no `apiKey` prop was set — as in the README.
 */
function envApiKey(): string {
  try {
    return process.env.REACT_APP_GOOGLE_MAPS_API_KEY || '';
  } catch {
    return '';
  }
}

/** Where the Maps script stands. */
interface MapLoader {
  hasKey: boolean;
  isLoaded: boolean;
  loadError?: Error;
}

/** Loads the Maps script — only rendered when there is a key to load it with. */
function WithMapsScript({ apiKey, children }: { apiKey: string; children: (loader: MapLoader) => ReactNode }) {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey,
    libraries: LIBRARIES,
  });
  return <>{children({ hasKey: true, isLoaded, loadError })}</>;
}

/**
 * GoogleMapField - Google Maps location picker with geocoding.
 *
 * Needs a Google Maps API key, from the `apiKey` prop or a build-time
 * `REACT_APP_GOOGLE_MAPS_API_KEY`. Without one it says so, keeps the
 * coordinate inputs, and requests no script — it used to request one with an
 * empty key.
 */
export const GoogleMapField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<MapCoordinates | null>>(
  function GoogleMapField(props, ref) {
    const apiKey = (props.field.props?.apiKey as string | undefined) || envApiKey();
    const body = (loader: MapLoader) => <MapFieldBody {...props} loader={loader} forwardedRef={ref} />;
    return apiKey ? <WithMapsScript apiKey={apiKey}>{body}</WithMapsScript> : body({ hasKey: false, isLoaded: false });
  }
);

function MapFieldBody({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
  loader,
  forwardedRef,
}: FieldComponentProps<MapCoordinates | null> & { loader: MapLoader; forwardedRef: ForwardedRef<HTMLDivElement> }) {
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const t = useT();

  const {
    lat = defaultCenter.lat,
    lng = defaultCenter.lng,
    zoom = 12,
    height = 300,
    draggable = true,
    showSearch = true,
  } = field.props || {};

  // Current coordinates from value or defaults
  const currentValue = (value as MapCoordinates) || null;
  // One object while the point is the same: the map re-centres whenever its
  // `center` is a new object, and a new one each render undid the user's pan.
  const center = useMemo(
    () => (currentValue ? { lat: currentValue.lat, lng: currentValue.lng } : { lat: lat as number, lng: lng as number }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentValue?.lat, currentValue?.lng, lat, lng]
  );
  const mapOptions = useMemo(
    () => ({
      disableDefaultUI: false,
      zoomControl: true,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
      draggable: !disabled && !readOnly,
    }),
    [disabled, readOnly]
  );

  const { hasKey, isLoaded, loadError } = loader;

  // Update coordinates when value changes externally
  useEffect(() => {
    if (currentValue && map) {
      map.setCenter({ lat: currentValue.lat, lng: currentValue.lng });
    }
    // Keyed on the coordinates rather than the object: currentValue is a
    // fresh object each render and would re-centre the map continuously.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentValue?.lat, currentValue?.lng, map]);

  // Handle map load
  const onMapLoad = useCallback((mapInstance: google.maps.Map) => {
    setMap(mapInstance);
  }, []);

  /**
   * Save a picked point at once, then its address when the geocoder answers
   * — unless a later pick came first. Answers arrive in any order, and an
   * old one used to overwrite the point picked after it.
   */
  const geocodes = useRef(0);
  const pick = useCallback(
    (point: MapCoordinates, latLng: google.maps.LatLng) => {
      const run = ++geocodes.current;
      onChange(point);
      if (typeof window === 'undefined' || typeof google === 'undefined' || !google.maps?.Geocoder) return;
      new google.maps.Geocoder().geocode({ location: latLng }, (results, status) => {
        if (run !== geocodes.current) return;
        if (status === 'OK' && results && results[0]) onChange({ ...point, address: results[0].formatted_address });
      });
    },
    [onChange]
  );

  // Handle map click (set marker position)
  const onMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (disabled || readOnly || !draggable || !e.latLng) return;

      pick({ lat: e.latLng.lat(), lng: e.latLng.lng() }, e.latLng);
    },
    [disabled, readOnly, draggable, pick]
  );

  // Handle marker drag end
  const onMarkerDragEnd = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (disabled || readOnly || !e.latLng) return;

      pick({ lat: e.latLng.lat(), lng: e.latLng.lng() }, e.latLng);
    },
    [disabled, readOnly, pick]
  );

  // Handle autocomplete place selection
  const onPlaceChanged = useCallback(() => {
    if (!autocomplete) return;

    const place = autocomplete.getPlace();
    if (!place.geometry || !place.geometry.location) return;

    setIsSearching(true);
    const location = place.geometry.location;
    const newCoords: MapCoordinates = {
      lat: location.lat(),
      lng: location.lng(),
      address: place.formatted_address || place.name,
    };

    onChange(newCoords);
    setIsSearching(false);

    // Center map on selected place
    if (map) {
      map.setCenter(location);
      if (place.geometry.viewport) {
        map.fitBounds(place.geometry.viewport);
      }
    }
  }, [autocomplete, map, onChange]);

  // A coordinate typed without its partner yet. The value is a point, so it
  // is stored once both are there; editing one used to zero the other.
  const [partial, setPartial] = useState<{ lat?: number; lng?: number }>({});

  const commitCoordinate = (axis: 'lat' | 'lng', next: number | null) => {
    const base = currentValue ? { lat: currentValue.lat, lng: currentValue.lng } : partial;
    const point: { lat?: number; lng?: number } = { ...base, [axis]: next ?? undefined };
    if (typeof point.lat === 'number' && typeof point.lng === 'number') {
      setPartial({});
      // Typed by hand, the old address no longer describes the point.
      onChange({ lat: point.lat, lng: point.lng });
      map?.setCenter({ lat: point.lat, lng: point.lng });
    } else {
      setPartial(point);
      if (currentValue) onChange(null);
    }
  };
  const coordinate = (axis: 'lat' | 'lng') => currentValue?.[axis] ?? partial[axis];

  // Open in Google Maps
  const openInGoogleMaps = () => {
    if (!currentValue) return;
    window.open(
      `https://www.google.com/maps?q=${currentValue.lat},${currentValue.lng}`,
      '_blank'
    );
  };

  // Render map or placeholder
  const renderMap = () => {
    if (!hasKey) {
      return (
        <div className="kwf-map-error flex items-center justify-center h-full">
          <div className="text-sm text-kwf-text-secondary text-center p-4">
            <p className="mb-2">{t('ui.mapKeyRequired', 'Google Maps API key required')}</p>
            <p className="text-xs">
              Provide an API key via the <code>apiKey</code> prop or{' '}
              <code>REACT_APP_GOOGLE_MAPS_API_KEY</code> environment variable
            </p>
          </div>
        </div>
      );
    }

    if (loadError) {
      return (
        <div className="kwf-map-error">
          <p className="text-sm text-kwf-error-text">
            {t('ui.mapFailed', 'Google Maps could not be loaded.')}
          </p>
        </div>
      );
    }

    if (!isLoaded) {
      return (
        <div className="kwf-map-loading flex items-center justify-center h-full">
          <div className="text-sm text-kwf-text-secondary">{t('ui.loadingMap', 'Loading map…')}</div>
        </div>
      );
    }

    return (
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={center}
        zoom={zoom as number}
        onLoad={onMapLoad}
        onClick={onMapClick}
        options={mapOptions}
      >
        {currentValue && (
          <Marker
            position={{ lat: currentValue.lat, lng: currentValue.lng }}
            draggable={!disabled && !readOnly && Boolean(draggable)}
            onDragEnd={onMarkerDragEnd}
          />
        )}
      </GoogleMap>
    );
  };

  // Labelled, described and marked invalid as a group, as every other field
  // is: its own label pointed at no element, and nothing carried the error.
  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-googlemap-field" asGroup>
      {(a11y) => (
        <div
          ref={forwardedRef}
          role="group"
          aria-labelledby={a11y.labelId}
          aria-invalid={a11y.inputProps['aria-invalid']}
          aria-errormessage={a11y.inputProps['aria-errormessage']}
          aria-describedby={a11y.inputProps['aria-describedby']}
        >
          {Boolean(showSearch) && isLoaded && (
            <div className="kwf-map-search mb-2">
              <Autocomplete
                onLoad={(autocompleteInstance: google.maps.places.Autocomplete) => setAutocomplete(autocompleteInstance)}
                onPlaceChanged={onPlaceChanged}
                options={{
                  fields: ['geometry.location', 'formatted_address', 'name'],
                }}
              >
                <input
                  type="text"
                  placeholder={t('ui.searchLocation', 'Search for a location…')}
                  aria-label={t('ui.searchLocation', 'Search for a location…')}
                  disabled={disabled || readOnly}
                  className={cn('kwf-input w-full', error && 'kwf-input-error')}
                  onBlur={onBlur}
                />
              </Autocomplete>
              {isSearching && <div className="text-xs text-kwf-text-secondary mt-1">{t('ui.searching', 'Searching…')}</div>}
            </div>
          )}

          <div
            className={cn(
              'kwf-map-container relative border border-kwf-border rounded-kwf overflow-hidden',
              disabled && 'kwf-disabled opacity-50',
              error && 'border-kwf-error'
            )}
            style={{ height: `${height}px` }}
          >
            {renderMap()}
          </div>

          <div className="kwf-map-inputs mt-2 flex gap-2 items-end">
            <div className="kwf-map-input-group flex-1">
              <label htmlFor={`${a11y.inputId}-lat`} className="kwf-map-input-label block text-xs text-kwf-text-secondary mb-1">
                {t('ui.latitude', 'Latitude')}
              </label>
              <CoordinateInput
                id={`${a11y.inputId}-lat`}
                value={coordinate('lat')}
                limit={90}
                onCommit={(next) => commitCoordinate('lat', next)}
                disabled={disabled || readOnly}
                invalid={Boolean(error)}
                onBlur={onBlur}
              />
            </div>
            <div className="kwf-map-input-group flex-1">
              <label htmlFor={`${a11y.inputId}-lng`} className="kwf-map-input-label block text-xs text-kwf-text-secondary mb-1">
                {t('ui.longitude', 'Longitude')}
              </label>
              <CoordinateInput
                id={`${a11y.inputId}-lng`}
                value={coordinate('lng')}
                limit={180}
                onCommit={(next) => commitCoordinate('lng', next)}
                disabled={disabled || readOnly}
                invalid={Boolean(error)}
                onBlur={onBlur}
              />
            </div>
            {currentValue && (
              <button
                type="button"
                onClick={openInGoogleMaps}
                disabled={disabled || readOnly}
                className="kwf-map-open-btn p-2 text-kwf-text-secondary hover:text-kwf-text transition-colors"
                title={t('ui.openInMaps', 'Open in Google Maps')}
                aria-label={t('ui.openInMaps', 'Open in Google Maps')}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-5 h-5"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </button>
            )}
          </div>

          {currentValue?.address && (
            <p className="kwf-map-address mt-2 text-sm text-kwf-text-secondary">
              {currentValue.address}
            </p>
          )}

        </div>
      )}
    </FieldWrapper>
  );
}

/**
 * A latitude or longitude, typed freely and saved on leaving the box or on
 * Enter — the keyboard alternative to the map. Controlled through
 * `toFixed(6)`, "40.7" became "40.700000" on the next keystroke, "-" was
 * reverted, and an empty value showed the default centre while nothing was
 * stored. Out of range or not a number, the edit is dropped.
 */
function CoordinateInput({
  id,
  value,
  limit,
  onCommit,
  disabled,
  invalid,
  onBlur,
}: {
  id: string;
  value: number | undefined;
  limit: number;
  onCommit: (next: number | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  onBlur?: () => void;
}) {
  // What is being typed; `null` while not editing, when the value shows.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (typeof value === 'number' ? String(Number(value.toFixed(6))) : '');

  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const text = draft.trim();
    if (text === '') return onCommit(null);
    const next = Number(text);
    if (Number.isFinite(next) && Math.abs(next) <= limit) onCommit(next);
  };

  return (
    <input
      id={id}
      type="text"
      // Coordinates go negative: not the decimal pad, which on iOS has no minus.
      inputMode={numericKeyboard(-limit)}
      value={shown}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
      onBlur={() => {
        commit();
        onBlur?.();
      }}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className={cn('kwf-input w-full', invalid && 'kwf-input-error')}
    />
  );
}

export default GoogleMapField;
