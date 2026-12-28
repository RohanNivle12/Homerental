import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Filter,
  MapPin,
  X,
  SlidersHorizontal,
  Map as MapIcon,
  List as ListIcon,
  ShieldCheck,
  Search as SearchIcon,
  AlertCircle,
  RotateCw,
  Home,
  Users,
  Utensils,
  Sparkles,
} from 'lucide-react';
import { propertyApi, commonApi, locationApi } from '../services/api';
import { Property, Amenity, LocationSearchResult } from '../types';
import { PropertyCard } from '../components/property/PropertyCard';
import { MapView } from '../components/map/MapView';
import {
  CascadingLocationSelector,
  CascadingLocationValue,
} from '../components/location/CascadingLocationSelector';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const PROPERTY_TYPES = [
  { value: 'APARTMENT', label: 'Apartment' },
  { value: 'INDEPENDENT_HOUSE', label: 'Builder Floor / House' },
  { value: 'VILLA', label: 'Gated Villa' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'PENTHOUSE', label: 'Penthouse' },
  { value: 'PG', label: 'PG / Co-Living' },
];

const FURNISHING_TYPES = [
  { value: 'FURNISHED', label: 'Fully Furnished' },
  { value: 'SEMI_FURNISHED', label: 'Semi-Furnished' },
  { value: 'UNFURNISHED', label: 'Unfurnished' },
];

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // India-Wide Cascading Location Hierarchy Filter State
  const [locationValue, setLocationValue] = useState<CascadingLocationValue>({
    stateId: searchParams.get('stateId') || undefined,
    stateName: searchParams.get('state') || undefined,
    districtId: searchParams.get('districtId') || undefined,
    districtName: searchParams.get('districtName') || undefined,
    subdistrictId: searchParams.get('subdistrictId') || undefined,
    subdistrictName: searchParams.get('subdistrictName') || undefined,
    villageId: searchParams.get('villageId') || undefined,
    villageName: searchParams.get('villageName') || undefined,
    localityId: searchParams.get('localityId') || undefined,
    locality: searchParams.get('locality') || undefined,
    postalCode: searchParams.get('postalCode') || searchParams.get('pincode') || undefined,
  });

  // Filters state from URL query params
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [locality, setLocality] = useState(searchParams.get('locality') || '');
  const [locationText, setLocationText] = useState(searchParams.get('locationText') || '');
  const [locSuggestions, setLocSuggestions] = useState<LocationSearchResult[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [minRent, setMinRent] = useState(searchParams.get('minRent') || '');
  const [maxRent, setMaxRent] = useState(searchParams.get('maxRent') || '');
  const [selectedBhk, setSelectedBhk] = useState<string[]>(
    searchParams.get('bedrooms') ? searchParams.get('bedrooms')!.split(',').filter(Boolean) : []
  );
  const [selectedTypes, setSelectedTypes] = useState<string[]>(
    searchParams.get('propertyType') ? searchParams.get('propertyType')!.split(',').filter(Boolean) : []
  );
  const [selectedFurnishing, setSelectedFurnishing] = useState<string[]>(
    searchParams.get('furnishing') ? searchParams.get('furnishing')!.split(',').filter(Boolean) : []
  );
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(
    searchParams.get('amenities') ? searchParams.get('amenities')!.split(',').filter(Boolean) : []
  );
  const [allAmenities, setAllAmenities] = useState<Amenity[]>([]);
  const [pgGender, setPgGender] = useState(searchParams.get('pgGender') || '');
  const [pgSharingType, setPgSharingType] = useState(searchParams.get('pgSharingType') || '');
  const [pgFoodIncluded, setPgFoodIncluded] = useState(searchParams.get('pgFoodIncluded') === 'true');
  const [rentalStatus, setRentalStatus] = useState<'AVAILABLE' | 'RENTED' | 'ALL'>(
    (searchParams.get('status') as any) || (searchParams.get('includeRented') === 'true' ? 'ALL' : 'AVAILABLE')
  );
  const [sortBy, setSortBy] = useState<'newest' | 'rent_asc' | 'rent_desc' | 'area_desc'>(
    (searchParams.get('sortBy') as any) || 'newest'
  );
  const [ownerVerifiedOnly, setOwnerVerifiedOnly] = useState(
    searchParams.get('ownerVerifiedOnly') === 'true'
  );

  // View mode: 'split' | 'list' | 'map'
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Data state
  const [properties, setProperties] = useState<Property[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Hover & selection synchronization between map and cards
  const [hoveredPropertyId, setHoveredPropertyId] = useState<string | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (suggestionBoxRef.current && !suggestionBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchLocationSuggestions = useCallback((term: string) => {
    if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
    const cleaned = term.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      setLocSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }
    setLoadingSuggestions(true);
    suggestionTimerRef.current = setTimeout(() => {
      locationApi
        .searchLocations(cleaned)
        .then((res) => setLocSuggestions(res.results || []))
        .catch(() => setLocSuggestions([]))
        .finally(() => setLoadingSuggestions(false));
    }, 250);
  }, []);

  // Fetch amenities reference list once
  useEffect(() => {
    commonApi
      .getAmenities()
      .then((res) => setAllAmenities(res.amenities || []))
      .catch((err) => console.error('Failed to load amenities:', err));
  }, []);

  // Synchronize state when URL query params change (back/forward or external navigation)
  useEffect(() => {
    setLocationValue({
      stateId: searchParams.get('stateId') || undefined,
      stateName: searchParams.get('state') || undefined,
      districtId: searchParams.get('districtId') || undefined,
      districtName: searchParams.get('districtName') || undefined,
      subdistrictId: searchParams.get('subdistrictId') || undefined,
      subdistrictName: searchParams.get('subdistrictName') || undefined,
      villageId: searchParams.get('villageId') || undefined,
      villageName: searchParams.get('villageName') || undefined,
      localityId: searchParams.get('localityId') || undefined,
      locality: searchParams.get('locality') || undefined,
      postalCode: searchParams.get('postalCode') || searchParams.get('pincode') || undefined,
    });
    setCity(searchParams.get('city') || '');
    setLocality(searchParams.get('locality') || '');
    setLocationText(searchParams.get('locationText') || '');
    setSearch(searchParams.get('search') || '');
    setMinRent(searchParams.get('minRent') || '');
    setMaxRent(searchParams.get('maxRent') || '');
    setSelectedBhk(searchParams.get('bedrooms') ? searchParams.get('bedrooms')!.split(',').filter(Boolean) : []);
    setSelectedTypes(searchParams.get('propertyType') ? searchParams.get('propertyType')!.split(',').filter(Boolean) : []);
    setSelectedFurnishing(searchParams.get('furnishing') ? searchParams.get('furnishing')!.split(',').filter(Boolean) : []);
    setSelectedAmenities(searchParams.get('amenities') ? searchParams.get('amenities')!.split(',').filter(Boolean) : []);
    setPgGender(searchParams.get('pgGender') || '');
    setPgSharingType(searchParams.get('pgSharingType') || '');
    setPgFoodIncluded(searchParams.get('pgFoodIncluded') === 'true');
    setRentalStatus(
      (searchParams.get('status') as any) || (searchParams.get('includeRented') === 'true' ? 'ALL' : 'AVAILABLE')
    );
    setSortBy((searchParams.get('sortBy') as any) || 'newest');
    setOwnerVerifiedOnly(searchParams.get('ownerVerifiedOnly') === 'true');
    setCurrentPage(searchParams.get('page') ? Number(searchParams.get('page')) : 1);
  }, [searchParams]);

  // Sync state to URL params
  const applyFilters = useCallback(
    (page = 1, updatedLocation?: CascadingLocationValue, overrides: Record<string, any> = {}) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      const loc = updatedLocation || locationValue;
      const params = new URLSearchParams();

      if (loc.stateId) params.set('stateId', loc.stateId);
      if (loc.stateName) params.set('state', loc.stateName);
      if (loc.districtId) params.set('districtId', loc.districtId);
      if (loc.districtName) params.set('districtName', loc.districtName);
      if (loc.subdistrictId) params.set('subdistrictId', loc.subdistrictId);
      if (loc.subdistrictName) params.set('subdistrictName', loc.subdistrictName);
      if (loc.villageId) params.set('villageId', loc.villageId);
      if (loc.villageName) params.set('villageName', loc.villageName);
      if (loc.localityId) params.set('localityId', loc.localityId);

      // Only pass city when filtering by a manual village/city text, NOT duplicating districtName
      const currentCity =
        overrides.city !== undefined
          ? overrides.city
          : !loc.villageId && loc.villageName
          ? loc.villageName
          : city;
      if (currentCity && currentCity.trim()) params.set('city', currentCity.trim());

      const currentLocality =
        overrides.locality !== undefined ? overrides.locality : loc.locality ?? locality;
      if (currentLocality && currentLocality.trim()) params.set('locality', currentLocality.trim());

      const currentPin = overrides.postalCode !== undefined ? overrides.postalCode : loc.postalCode || '';
      if (currentPin && currentPin.trim()) params.set('postalCode', currentPin.trim());

      const currentLocText =
        overrides.locationText !== undefined ? overrides.locationText : locationText;
      if (currentLocText && currentLocText.trim()) {
        params.set('locationText', currentLocText.trim().replace(/\s+/g, ' '));
      }

      const currentSearch = overrides.search !== undefined ? overrides.search : search;
      if (currentSearch && currentSearch.trim()) params.set('search', currentSearch.trim());

      const currentMinRent = overrides.minRent !== undefined ? overrides.minRent : minRent;
      if (currentMinRent) params.set('minRent', String(currentMinRent));

      const currentMaxRent = overrides.maxRent !== undefined ? overrides.maxRent : maxRent;
      if (currentMaxRent) params.set('maxRent', String(currentMaxRent));

      const currentBhk = overrides.selectedBhk !== undefined ? overrides.selectedBhk : selectedBhk;
      if (currentBhk.length > 0) params.set('bedrooms', currentBhk.join(','));

      const currentTypes = overrides.selectedTypes !== undefined ? overrides.selectedTypes : selectedTypes;
      if (currentTypes.length > 0) params.set('propertyType', currentTypes.join(','));

      const currentFurnishing =
        overrides.selectedFurnishing !== undefined ? overrides.selectedFurnishing : selectedFurnishing;
      if (currentFurnishing.length > 0) params.set('furnishing', currentFurnishing.join(','));

      const currentAmenities =
        overrides.selectedAmenities !== undefined ? overrides.selectedAmenities : selectedAmenities;
      if (currentAmenities.length > 0) params.set('amenities', currentAmenities.join(','));

      const currentPgGender = overrides.pgGender !== undefined ? overrides.pgGender : pgGender;
      if (currentPgGender) params.set('pgGender', currentPgGender);

      const currentPgSharing = overrides.pgSharingType !== undefined ? overrides.pgSharingType : pgSharingType;
      if (currentPgSharing) params.set('pgSharingType', currentPgSharing);

      const currentPgFood =
        overrides.pgFoodIncluded !== undefined ? overrides.pgFoodIncluded : pgFoodIncluded;
      if (currentPgFood) params.set('pgFoodIncluded', 'true');

      const currentStatus = overrides.rentalStatus !== undefined ? overrides.rentalStatus : rentalStatus;
      if (currentStatus === 'RENTED') {
        params.set('status', 'RENTED');
      } else if (currentStatus === 'ALL') {
        params.set('includeRented', 'true');
        params.set('status', 'ALL');
      }

      const currentSortBy = overrides.sortBy !== undefined ? overrides.sortBy : sortBy;
      if (currentSortBy !== 'newest') params.set('sortBy', currentSortBy);

      const currentVerified =
        overrides.ownerVerifiedOnly !== undefined ? overrides.ownerVerifiedOnly : ownerVerifiedOnly;
      if (currentVerified) params.set('ownerVerifiedOnly', 'true');

      if (page > 1) params.set('page', String(page));

      setSearchParams(params, { replace: true });
      setCurrentPage(page);
    },
    [
      locationValue,
      city,
      locality,
      locationText,
      search,
      minRent,
      maxRent,
      selectedBhk,
      selectedTypes,
      selectedFurnishing,
      selectedAmenities,
      pgGender,
      pgSharingType,
      pgFoodIncluded,
      rentalStatus,
      sortBy,
      ownerVerifiedOnly,
      setSearchParams,
    ]
  );

  // Debounced trigger for text / rent / locality / PIN inputs
  const scheduleDebouncedApply = useCallback(
    (updatedLocation?: CascadingLocationValue, overrides: Record<string, any> = {}) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        applyFilters(1, updatedLocation, overrides);
      }, 350);
    },
    [applyFilters]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // Fetch properties whenever query parameters change (with AbortController for stale request protection)
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setSearchError(null);

    const filterPayload = {
      stateId: searchParams.get('stateId') || undefined,
      districtId: searchParams.get('districtId') || undefined,
      subdistrictId: searchParams.get('subdistrictId') || undefined,
      villageId: searchParams.get('villageId') || undefined,
      localityId: searchParams.get('localityId') || undefined,
      state: searchParams.get('state') || undefined,
      city: searchParams.get('city') || undefined,
      locality: searchParams.get('locality') || undefined,
      postalCode: searchParams.get('postalCode') || searchParams.get('pincode') || undefined,
      locationText: searchParams.get('locationText') || undefined,
      search: searchParams.get('search') || undefined,
      minRent: searchParams.get('minRent') ? Number(searchParams.get('minRent')) : undefined,
      maxRent: searchParams.get('maxRent') ? Number(searchParams.get('maxRent')) : undefined,
      bedrooms: searchParams.get('bedrooms') || undefined,
      propertyType: searchParams.get('propertyType') || undefined,
      furnishing: searchParams.get('furnishing') || undefined,
      amenities: searchParams.get('amenities') || undefined,
      pgGender: searchParams.get('pgGender') || undefined,
      pgSharingType: searchParams.get('pgSharingType') || undefined,
      pgFoodIncluded: searchParams.get('pgFoodIncluded') === 'true' ? true : undefined,
      status:
        (searchParams.get('status') as any) ||
        (searchParams.get('includeRented') === 'true' ? 'ALL' : 'AVAILABLE'),
      includeRented: searchParams.get('includeRented') === 'true' ? true : undefined,
      sortBy: (searchParams.get('sortBy') as any) || 'newest',
      ownerVerifiedOnly: searchParams.get('ownerVerifiedOnly') === 'true' ? true : undefined,
      page: searchParams.get('page') ? Number(searchParams.get('page')) : 1,
      limit: 12,
    };

    propertyApi
      .getProperties(filterPayload, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setProperties(res.properties || []);
        setTotalCount(res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
        setSearchError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        console.error('Fetch properties error:', err);
        setSearchError(err?.message || 'Could not fetch properties. Please try again.');
        setProperties([]);
        setTotalCount(0);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [searchParams]);

  const handleClearFilters = () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setLocationValue({});
    setCity('');
    setLocality('');
    setLocationText('');
    setLocSuggestions([]);
    setShowSuggestions(false);
    setSearch('');
    setMinRent('');
    setMaxRent('');
    setSelectedBhk([]);
    setSelectedTypes([]);
    setSelectedFurnishing([]);
    setSelectedAmenities([]);
    setPgGender('');
    setPgSharingType('');
    setPgFoodIncluded(false);
    setRentalStatus('AVAILABLE');
    setSortBy('newest');
    setOwnerVerifiedOnly(false);
    setSearchError(null);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const toggleBhk = (bhk: string) => {
    const updated = selectedBhk.includes(bhk)
      ? selectedBhk.filter((b) => b !== bhk)
      : [...selectedBhk, bhk];
    setSelectedBhk(updated);
    applyFilters(1, undefined, { selectedBhk: updated });
  };

  const toggleType = (t: string) => {
    const updated = selectedTypes.includes(t)
      ? selectedTypes.filter((item) => item !== t)
      : [...selectedTypes, t];
    setSelectedTypes(updated);
    applyFilters(1, undefined, { selectedTypes: updated });
  };

  const toggleFurnishing = (f: string) => {
    const updated = selectedFurnishing.includes(f)
      ? selectedFurnishing.filter((item) => item !== f)
      : [...selectedFurnishing, f];
    setSelectedFurnishing(updated);
    applyFilters(1, undefined, { selectedFurnishing: updated });
  };

  const toggleAmenity = (amenityName: string) => {
    const updated = selectedAmenities.includes(amenityName)
      ? selectedAmenities.filter((a) => a !== amenityName)
      : [...selectedAmenities, amenityName];
    setSelectedAmenities(updated);
    applyFilters(1, undefined, { selectedAmenities: updated });
  };

  const activeLocationLabel = [
    locationText.trim() || undefined,
    locationValue.locality,
    locationValue.villageName || city,
    locationValue.subdistrictName ? `${locationValue.subdistrictName} Taluka` : undefined,
    locationValue.districtName,
    locationValue.stateName,
  ]
    .filter(Boolean)
    .join(', ');

  const renderPagination = () =>
    totalPages > 1 ? (
      <div className="flex items-center justify-center gap-2 pt-4">
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
          <button
            key={pg}
            onClick={() => applyFilters(pg)}
            className={`w-8 h-8 rounded-xl text-xs font-bold transition ${
              currentPage === pg
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {pg}
          </button>
        ))}
      </div>
    ) : null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Search & Filter Bar */}
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 lg:px-8 py-3 sticky top-20 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-bold text-slate-800">
              {loading
                ? 'Searching...'
                : searchError
                ? 'Search unavailable'
                : rentalStatus === 'RENTED'
                ? `${totalCount} Rented Properties`
                : `${totalCount} Homes Available`}
            </span>
            <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full flex items-center gap-1">
              <MapPin className="w-3 h-3" /> {activeLocationLabel || 'All India'}
            </span>
            {ownerVerifiedOnly && (
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Verified Only
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => {
                const nextSort = e.target.value as any;
                setSortBy(nextSort);
                applyFilters(1, undefined, { sortBy: nextSort });
              }}
              className="text-xs font-semibold text-slate-700 bg-gray-100 hover:bg-gray-200/80 px-3 py-2 rounded-xl border border-gray-200 focus:outline-none cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="rent_asc">Rent: Low to High</option>
              <option value="rent_desc">Rent: High to Low</option>
              <option value="area_desc">Size: Largest First</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 text-slate-600">
              <button
                onClick={() => setViewMode('split')}
                title="Split View (List + Map)"
                className={`p-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition ${
                  viewMode === 'split' ? 'bg-white text-blue-600 shadow-xs font-bold' : 'hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Split</span>
              </button>
              <button
                onClick={() => setViewMode('list')}
                title="List View Only"
                className={`p-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition ${
                  viewMode === 'list' ? 'bg-white text-blue-600 shadow-xs font-bold' : 'hover:text-slate-900'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
              <button
                onClick={() => setViewMode('map')}
                title="Map View Only"
                className={`p-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition ${
                  viewMode === 'map' ? 'bg-white text-blue-600 shadow-xs font-bold' : 'hover:text-slate-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Map</span>
              </button>
            </div>

            {/* Mobile Filter Drawer Button */}
            <button
              onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
              className="lg:hidden flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold"
            >
              <Filter className="w-3.5 h-3.5" />
              Filters
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Filter Sidebar (Desktop & Mobile Drawer) */}
          <aside
            className={`lg:col-span-1 bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm space-y-6 ${
              mobileFilterOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                Filter Properties
              </h3>
              <button
                onClick={handleClearFilters}
                className="text-xs text-rose-600 hover:underline font-semibold"
              >
                Clear All
              </button>
            </div>

            {/* Free-text Keyword Search (Debounced) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
                <SearchIcon className="w-3.5 h-3.5 text-blue-600" />
                Keyword Search
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearch(val);
                    scheduleDebouncedApply(undefined, { search: val });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      applyFilters(1, undefined, { search });
                    }
                  }}
                  placeholder="e.g. 2 BHK, CIDCO, Balcony..."
                  className="w-full pl-3 pr-8 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 placeholder:text-slate-400"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      applyFilters(1, undefined, { search: '' });
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* India-Wide Cascading Administrative Location Selector */}
            <div className="space-y-3">
              {/* Direct Manual / Quick Location Text Search (Verified + User-Entered) */}
              <div ref={suggestionBoxRef} className="relative">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  Location Not Listed? Type Any Place
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={locationText}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLocationText(val);
                      setShowSuggestions(true);
                      fetchLocationSuggestions(val);
                      scheduleDebouncedApply(undefined, { locationText: val });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setShowSuggestions(false);
                        applyFilters(1, undefined, { locationText });
                      }
                    }}
                    placeholder="Type district, taluka, village, town or locality..."
                    className="w-full pl-3 pr-8 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 placeholder:text-slate-400"
                  />
                  {locationText && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocationText('');
                        setLocSuggestions([]);
                        setShowSuggestions(false);
                        applyFilters(1, undefined, { locationText: '' });
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {showSuggestions && locationText.trim().length >= 2 && (
                  <div className="absolute z-40 mt-1 w-full bg-white rounded-xl border border-gray-200 shadow-lg max-h-56 overflow-y-auto p-1 space-y-0.5">
                    {loadingSuggestions && (
                      <div className="px-3 py-2 text-[11px] text-slate-500">Searching locations...</div>
                    )}
                    {locSuggestions.map((s) => (
                      <button
                        key={`${s.type}_${s.id}`}
                        type="button"
                        onClick={() => {
                          setShowSuggestions(false);
                          if (s.type === 'MANUAL') {
                            const updatedLoc: CascadingLocationValue = {
                              ...locationValue,
                              ...(s.stateId ? { stateId: s.stateId, stateName: s.stateName } : {}),
                              ...(s.districtId ? { districtId: s.districtId, districtName: s.districtName } : {}),
                              ...(s.subdistrictId ? { subdistrictId: s.subdistrictId, subdistrictName: s.subdistrictName } : {}),
                            };
                            setLocationValue(updatedLoc);
                            setLocationText(s.name);
                            applyFilters(1, updatedLoc, { locationText: s.name });
                          } else {
                            const nextLoc: CascadingLocationValue = {
                              stateId: s.stateId,
                              stateName: s.stateName,
                              districtId: s.districtId,
                              districtName: s.districtName,
                              subdistrictId: s.subdistrictId,
                              subdistrictName: s.subdistrictName,
                              villageId: s.villageId,
                              villageName: s.villageName,
                              localityId: s.localityId,
                              locality: s.locality,
                              postalCode: s.pincode || locationValue.postalCode,
                            };
                            setLocationValue(nextLoc);
                            setLocationText('');
                            applyFilters(1, nextLoc, { locationText: '', city: '' });
                          }
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 text-xs transition flex flex-col"
                      >
                        <span className="font-semibold text-slate-800">{s.name}</span>
                        <span className="text-[10px] text-slate-500 truncate">{s.breadcrumb}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setShowSuggestions(false);
                        applyFilters(1, undefined, { locationText });
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-blue-700 border-t border-gray-100"
                    >
                      Search properties matching &quot;{locationText.trim()}&quot;
                    </button>
                  </div>
                )}
              </div>

              <CascadingLocationSelector
                value={locationValue}
                onChange={(newLoc) => {
                  const textOnlyChanged =
                    newLoc.stateId === locationValue.stateId &&
                    newLoc.districtId === locationValue.districtId &&
                    newLoc.subdistrictId === locationValue.subdistrictId &&
                    newLoc.villageId === locationValue.villageId &&
                    newLoc.villageName === locationValue.villageName &&
                    (newLoc.locality !== locationValue.locality ||
                      newLoc.postalCode !== locationValue.postalCode);

                  setLocationValue(newLoc);
                  if (textOnlyChanged) {
                    scheduleDebouncedApply(newLoc);
                  } else {
                    applyFilters(1, newLoc, {
                      city: !newLoc.villageId && newLoc.villageName ? newLoc.villageName : '',
                    });
                  }
                }}
                layout="stacked"
                showLocalityInput={true}
                showPincodeInput={true}
                defaultAllIndia={true}
              />
            </div>

            {/* Rental & Availability Status */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-purple-600" />
                Rental Status
              </label>
              <div className="grid grid-cols-3 gap-1 bg-gray-100 p-1 rounded-xl text-xs font-medium text-slate-600">
                <button
                  type="button"
                  onClick={() => {
                    setRentalStatus('AVAILABLE');
                    applyFilters(1, undefined, { rentalStatus: 'AVAILABLE' });
                  }}
                  className={`py-1.5 rounded-lg text-center font-semibold text-[11px] transition ${
                    rentalStatus === 'AVAILABLE' ? 'bg-white text-blue-600 shadow-xs' : 'hover:text-slate-900'
                  }`}
                >
                  Available
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRentalStatus('ALL');
                    applyFilters(1, undefined, { rentalStatus: 'ALL' });
                  }}
                  className={`py-1.5 rounded-lg text-center font-semibold text-[11px] transition ${
                    rentalStatus === 'ALL' ? 'bg-white text-blue-600 shadow-xs' : 'hover:text-slate-900'
                  }`}
                >
                  All Homes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRentalStatus('RENTED');
                    applyFilters(1, undefined, { rentalStatus: 'RENTED' });
                  }}
                  className={`py-1.5 rounded-lg text-center font-semibold text-[11px] transition ${
                    rentalStatus === 'RENTED' ? 'bg-white text-purple-600 shadow-xs' : 'hover:text-slate-900'
                  }`}
                >
                  Rented
                </button>
              </div>
            </div>

            {/* Rent Budget Range (Debounced) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Monthly Rent (₹)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={minRent}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMinRent(val);
                    scheduleDebouncedApply(undefined, { minRent: val });
                  }}
                  placeholder="Min (e.g. 5000)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-gray-200"
                />
                <input
                  type="number"
                  value={maxRent}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMaxRent(val);
                    scheduleDebouncedApply(undefined, { maxRent: val });
                  }}
                  placeholder="Max (e.g. 150000)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-gray-200"
                />
              </div>
            </div>

            {/* Bedroom Chips */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Bedrooms (BHK)
              </label>
              <div className="flex flex-wrap gap-2">
                {['1', '2', '3', '4'].map((bhk) => (
                  <button
                    key={bhk}
                    type="button"
                    onClick={() => toggleBhk(bhk)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      selectedBhk.includes(bhk)
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-gray-50 text-slate-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {bhk} BHK
                  </button>
                ))}
              </div>
            </div>

            {/* Property Types */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Property Type
              </label>
              <div className="space-y-1.5">
                {PROPERTY_TYPES.map((pt) => (
                  <label
                    key={pt.value}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:text-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTypes.includes(pt.value)}
                      onChange={() => toggleType(pt.value)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>{pt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* PG & Co-Living Options */}
            {selectedTypes.includes('PG') && (
              <div className="p-3.5 bg-blue-50/60 rounded-2xl border border-blue-100 space-y-3 animate-in fade-in duration-200">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  PG Preferences
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Gender Suitability
                  </label>
                  <select
                    value={pgGender}
                    onChange={(e) => {
                      setPgGender(e.target.value);
                      applyFilters(1, undefined, { pgGender: e.target.value });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-blue-200 bg-white"
                  >
                    <option value="">Any Gender</option>
                    <option value="MALE">Boys Only</option>
                    <option value="FEMALE">Girls Only</option>
                    <option value="CO_LIVING">Co-Living / Any</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Room Sharing
                  </label>
                  <select
                    value={pgSharingType}
                    onChange={(e) => {
                      setPgSharingType(e.target.value);
                      applyFilters(1, undefined, { pgSharingType: e.target.value });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-blue-200 bg-white"
                  >
                    <option value="">Any Sharing</option>
                    <option value="SINGLE">Private (Single)</option>
                    <option value="DOUBLE">2 Sharing</option>
                    <option value="TRIPLE">3 Sharing</option>
                    <option value="FOUR_PLUS">4+ Sharing</option>
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={pgFoodIncluded}
                      onChange={(e) => {
                        setPgFoodIncluded(e.target.checked);
                        applyFilters(1, undefined, { pgFoodIncluded: e.target.checked });
                      }}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="flex items-center gap-1 font-medium">
                      <Utensils className="w-3.5 h-3.5 text-amber-600" /> Food Included
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Furnishing Status */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Furnishing
              </label>
              <div className="space-y-1.5">
                {FURNISHING_TYPES.map((f) => (
                  <label
                    key={f.value}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:text-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedFurnishing.includes(f.value)}
                      onChange={() => toggleFurnishing(f.value)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>{f.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Amenities */}
            {allAmenities.length > 0 && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Amenities
                </label>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {allAmenities.map((am) => (
                    <label
                      key={am.id}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:text-slate-900"
                    >
                      <input
                        type="checkbox"
                        checked={selectedAmenities.includes(am.name)}
                        onChange={() => toggleAmenity(am.name)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="truncate">{am.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Verified Landlord Toggle */}
            <div className="pt-2 border-t border-gray-100">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Verified Owners Only
                </span>
                <input
                  type="checkbox"
                  checked={ownerVerifiedOnly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOwnerVerifiedOnly(checked);
                    applyFilters(1, undefined, { ownerVerifiedOnly: checked });
                  }}
                  className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                />
              </label>
            </div>

            {/* Apply button */}
            <button
              onClick={() => {
                applyFilters(1);
                setMobileFilterOpen(false);
              }}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition"
            >
              Apply Filter Selection
            </button>
          </aside>

          {/* Results Grid & Map Container */}
          <main className="lg:col-span-3 space-y-6">
            {/* View Mode Split/Map/List Rendering */}
            {viewMode === 'map' ? (
              <div className="h-[75vh] w-full sticky top-36">
                <MapView
                  properties={properties}
                  selectedPropertyId={selectedPropertyId || hoveredPropertyId}
                  onSelectProperty={(id) => setSelectedPropertyId(id)}
                  className="w-full h-full"
                />
              </div>
            ) : viewMode === 'split' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Properties Cards List */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Mobile Quick Map Switcher */}
                  <div className="lg:hidden flex items-center justify-between bg-blue-50/90 border border-blue-200/80 px-3.5 py-2.5 rounded-2xl text-xs">
                    <span className="font-semibold text-blue-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      Showing {properties.length} homes on map
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewMode('map')}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs flex items-center gap-1 transition"
                    >
                      <MapIcon className="w-3.5 h-3.5" /> Full Map
                    </button>
                  </div>

                  {searchError ? (
                    <div className="bg-rose-50 border border-rose-200 p-8 rounded-3xl text-center space-y-3">
                      <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
                      <h4 className="text-base font-bold text-rose-900">Unable to Load Properties</h4>
                      <p className="text-xs text-rose-700 max-w-md mx-auto">{searchError}</p>
                      <button
                        type="button"
                        onClick={() => applyFilters(currentPage)}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 mx-auto transition shadow-sm"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> Retry Search
                      </button>
                    </div>
                  ) : loading ? (
                    <div className="py-24 flex justify-center">
                      <LoadingSpinner size="lg" />
                    </div>
                  ) : properties.length === 0 ? (
                    <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                        <MapPin className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-slate-800">No Properties Found</h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        {locationText.trim()
                          ? `No properties currently match "${locationText.trim()}"${locationValue.districtName ? ` in ${locationValue.districtName}` : ''}. Try checking the spelling or clearing filters.`
                          : 'No homes matched your current search filters. Try widening your rent budget or clearing selected filters.'}
                      </p>
                      <button
                        onClick={handleClearFilters}
                        className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {properties.map((p) => (
                        <PropertyCard
                          key={p.id}
                          property={p}
                          isHighlighted={p.id === selectedPropertyId || p.id === hoveredPropertyId}
                          onHover={(id) => setHoveredPropertyId(id)}
                        />
                      ))}
                    </div>
                  )}

                  {renderPagination()}
                </div>

                {/* Sticky Side Map */}
                <div className="hidden lg:block lg:col-span-5 sticky top-36 h-[75vh]">
                  <MapView
                    properties={properties}
                    selectedPropertyId={selectedPropertyId || hoveredPropertyId}
                    onSelectProperty={(id) => {
                      setSelectedPropertyId(id);
                      const el = document.getElementById(`property-${id}`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="w-full h-full shadow-sm"
                  />
                </div>
              </div>
            ) : (
              // List Only View
              <div className="space-y-6">
                {searchError ? (
                  <div className="bg-rose-50 border border-rose-200 p-8 rounded-3xl text-center space-y-3">
                    <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
                    <h4 className="text-base font-bold text-rose-900">Unable to Load Properties</h4>
                    <p className="text-xs text-rose-700 max-w-md mx-auto">{searchError}</p>
                    <button
                      type="button"
                      onClick={() => applyFilters(currentPage)}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 mx-auto transition shadow-sm"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> Retry Search
                    </button>
                  </div>
                ) : loading ? (
                  <div className="py-24 flex justify-center">
                    <LoadingSpinner size="lg" />
                  </div>
                ) : properties.length === 0 ? (
                  <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-3">
                    <h4 className="text-base font-bold text-slate-800">No Properties Found</h4>
                    <p className="text-xs text-slate-500">
                      {locationText.trim()
                        ? `No properties currently match "${locationText.trim()}". Try adjusting your location text or clearing filters.`
                        : 'Try adjusting your filters or rent range.'}
                    </p>
                    <button
                      onClick={handleClearFilters}
                      className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {properties.map((p) => (
                      <PropertyCard key={p.id} property={p} />
                    ))}
                  </div>
                )}

                {renderPagination()}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
