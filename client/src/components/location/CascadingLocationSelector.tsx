import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  ChevronDown,
  X,
  Search,
  Building2,
  Map as MapIcon,
  Compass,
  Landmark,
  Check,
  AlertCircle,
  Loader2,
  RotateCw,
} from 'lucide-react';
import { locationApi } from '../../services/api';
import { State, District, Subdistrict, Village, Locality } from '../../types';

export interface CascadingLocationValue {
  stateId?: string;
  stateName?: string;
  districtId?: string;
  districtName?: string;
  subdistrictId?: string;
  subdistrictName?: string;
  villageId?: string;
  villageName?: string;
  localityId?: string;
  locality?: string;
  postalCode?: string;
  manualDistrictName?: string;
  manualTalukaName?: string;
  manualVillageName?: string;
  manualTownName?: string;
  manualLocalityName?: string;
}

export interface CascadingLocationSelectorProps {
  value: CascadingLocationValue;
  onChange: (val: CascadingLocationValue) => void;
  required?: boolean;
  layout?: 'grid' | 'stacked' | 'horizontal';
  showLocalityInput?: boolean;
  showPincodeInput?: boolean;
  allowManualFallback?: boolean;
  defaultAllIndia?: boolean;
  className?: string;
}

interface SelectItem {
  id: string;
  name: string;
  badge?: string;
  searchKeywords?: string;
}

interface SearchableSelectProps {
  label: string;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  allowCustom?: boolean;
  onRequestManual?: () => void;
  emptyMessage?: string;
  items: SelectItem[];
  selectedId?: string;
  selectedLabelFallback?: string;
  onSelect: (item: { id?: string; name: string } | null) => void;
  icon: React.ReactNode;
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  placeholder,
  disabled = false,
  loading = false,
  error = null,
  onRetry,
  allowCustom = false,
  onRequestManual,
  emptyMessage,
  items,
  selectedId,
  selectedLabelFallback,
  onSelect,
  icon,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedItem =
    selectedId !== undefined && selectedId !== ''
      ? items.find((i) => String(i.id) === String(selectedId))
      : undefined;

  const displayLabel = selectedItem?.name || selectedLabelFallback || '';

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedTerm = searchTerm.trim().toLowerCase();
  const filteredItems = normalizedTerm
    ? items.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedTerm) ||
          (item.searchKeywords && item.searchKeywords.toLowerCase().includes(normalizedTerm))
      )
    : items;

  const hasSelection = Boolean(selectedId || selectedLabelFallback);

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          {icon}
          {label}
        </span>
        {hasSelection && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(null);
            }}
            className="text-[10px] text-slate-400 hover:text-rose-600 font-normal normal-case flex items-center gap-0.5"
          >
            <X className="w-2.5 h-2.5" /> Clear
          </button>
        )}
      </label>

      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between text-xs transition ${
          error
            ? 'border-rose-300 bg-rose-50/40 text-rose-700'
            : disabled
            ? 'bg-slate-50 border-gray-200 text-slate-400 cursor-not-allowed'
            : isOpen
            ? 'border-blue-600 ring-2 ring-blue-500/20 bg-white text-slate-800'
            : hasSelection
            ? 'border-gray-300 bg-white text-slate-900 font-medium'
            : 'border-gray-200 bg-white text-slate-400 hover:border-gray-300'
        }`}
      >
        <div className="truncate flex items-center gap-2">
          {loading ? (
            <span className="flex items-center gap-1.5 text-blue-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...
            </span>
          ) : (
            <span className="truncate">{displayLabel || placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {error && (
        <div className="mt-1 flex items-center justify-between text-[11px] text-rose-600 px-1">
          <span className="flex items-center gap-1 truncate">
            <AlertCircle className="w-3 h-3 shrink-0" /> {error}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-blue-600 hover:underline font-semibold flex items-center gap-0.5 shrink-0 ml-2"
            >
              <RotateCw className="w-2.5 h-2.5" /> Retry
            </button>
          )}
        </div>
      )}

      {isOpen && !disabled && !loading && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 min-w-[210px]">
          <div className="p-2 border-b border-gray-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Search or type ${label.toLowerCase()}...`}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1 divide-y divide-gray-50">
            {filteredItems.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 space-y-2">
                <span>{emptyMessage || `No matching ${label.toLowerCase()} found`}</span>
                {allowCustom && searchTerm.trim().length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({ id: undefined, name: searchTerm.trim() });
                      setIsOpen(false);
                      setSearchTerm('');
                    }}
                    className="w-full py-1.5 px-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-semibold text-center block transition"
                  >
                    + Use manual entry: &quot;{searchTerm.trim()}&quot;
                  </button>
                )}
              </div>
            ) : (
              <>
                {filteredItems.map((item) => {
                  const isSelected = Boolean(selectedId && String(item.id) === String(selectedId));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect({ id: item.id, name: item.name });
                        setIsOpen(false);
                        setSearchTerm('');
                      }}
                      className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between transition ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="truncate">{item.name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.badge && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            {item.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                    </button>
                  );
                })}
                {allowCustom &&
                  searchTerm.trim().length > 1 &&
                  !filteredItems.some(
                    (i) => i.name.toLowerCase() === searchTerm.trim().toLowerCase()
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelect({ id: undefined, name: searchTerm.trim() });
                        setIsOpen(false);
                        setSearchTerm('');
                      }}
                      className="w-full py-2 px-3 text-blue-600 hover:bg-blue-50 rounded-lg text-xs font-semibold text-left border-t border-gray-100 flex items-center gap-1"
                    >
                      + Use manual entry: &quot;{searchTerm.trim()}&quot;
                    </button>
                  )}
                {onRequestManual && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onRequestManual();
                    }}
                    className="w-full py-2 px-3 text-amber-700 hover:bg-amber-50 rounded-lg text-xs font-semibold text-left border-t border-gray-100 flex items-center justify-between"
                  >
                    <span>Other / Location Not Found?</span>
                    <span className="text-[10px] font-normal text-amber-600">Enter manually</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const CascadingLocationSelector: React.FC<CascadingLocationSelectorProps> = ({
  value,
  onChange,
  layout = 'grid',
  showLocalityInput = true,
  showPincodeInput = true,
  allowManualFallback = false,
  defaultAllIndia = false,
  className = '',
}) => {
  const hasAnyManual = Boolean(
    value.manualDistrictName ||
      value.manualTalukaName ||
      value.manualVillageName ||
      value.manualTownName ||
      value.manualLocalityName
  );
  const [showManualPanel, setShowManualPanel] = useState<boolean>(hasAnyManual);

  useEffect(() => {
    if (hasAnyManual) {
      setShowManualPanel(true);
    }
  }, [hasAnyManual]);
  const [states, setStates] = useState<State[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [subdistricts, setSubdistricts] = useState<Subdistrict[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [localityOptions, setLocalityOptions] = useState<Locality[]>([]);

  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingSubdistricts, setLoadingSubdistricts] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);

  const [statesError, setStatesError] = useState<string | null>(null);
  const [districtsError, setDistrictsError] = useState<string | null>(null);
  const [subdistrictsError, setSubdistrictsError] = useState<string | null>(null);
  const [villagesError, setVillagesError] = useState<string | null>(null);

  // Refs to guard against asynchronous race conditions
  const latestStateRef = useRef<string | undefined>(value.stateId);
  const latestDistrictRef = useRef<string | undefined>(value.districtId);
  const latestSubdistrictRef = useRef<string | undefined>(value.subdistrictId);

  const loadStates = useCallback(async () => {
    setLoadingStates(true);
    setStatesError(null);
    try {
      const res = await locationApi.getStates();
      setStates(res.states || []);
    } catch (err: any) {
      setStatesError(err?.message || 'Failed to load states');
    } finally {
      setLoadingStates(false);
    }
  }, []);

  useEffect(() => {
    loadStates();
  }, [loadStates]);

  const loadDistricts = useCallback(async (stateId?: string) => {
    latestStateRef.current = stateId;
    if (!stateId) {
      setDistricts([]);
      setSubdistricts([]);
      setVillages([]);
      setLocalityOptions([]);
      setDistrictsError(null);
      return;
    }

    setLoadingDistricts(true);
    setDistrictsError(null);
    try {
      const res = await locationApi.getDistricts(stateId);
      if (latestStateRef.current === stateId) {
        setDistricts(res.districts || []);
      }
    } catch (err: any) {
      if (latestStateRef.current === stateId) {
        setDistrictsError(err?.message || 'Failed to load districts');
      }
    } finally {
      if (latestStateRef.current === stateId) {
        setLoadingDistricts(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDistricts(value.stateId);
  }, [value.stateId, loadDistricts]);

  const loadSubdistrictsAndLocalities = useCallback(async (districtId?: string) => {
    latestDistrictRef.current = districtId;
    if (!districtId) {
      setSubdistricts([]);
      setVillages([]);
      setLocalityOptions([]);
      setSubdistrictsError(null);
      return;
    }

    setLoadingSubdistricts(true);
    setSubdistrictsError(null);
    try {
      const [subRes, locRes] = await Promise.all([
        locationApi.getSubdistricts(districtId),
        locationApi.getLocalities({ districtId }).catch(() => ({ localities: [] })),
      ]);
      if (latestDistrictRef.current === districtId) {
        setSubdistricts(subRes.subdistricts || []);
        setLocalityOptions(locRes.localities || []);
      }
    } catch (err: any) {
      if (latestDistrictRef.current === districtId) {
        setSubdistrictsError(err?.message || 'Failed to load talukas');
      }
    } finally {
      if (latestDistrictRef.current === districtId) {
        setLoadingSubdistricts(false);
      }
    }
  }, []);

  useEffect(() => {
    loadSubdistrictsAndLocalities(value.districtId);
  }, [value.districtId, loadSubdistrictsAndLocalities]);

  const loadVillages = useCallback(async (districtId?: string, subdistrictId?: string) => {
    latestSubdistrictRef.current = subdistrictId;
    if (!districtId || (!subdistrictId && subdistricts.length > 0)) {
      if (!subdistrictId) setVillages([]);
      setVillagesError(null);
      return;
    }

    setLoadingVillages(true);
    setVillagesError(null);
    try {
      const res = await locationApi.getVillages(
        subdistrictId ? { subdistrictId } : { districtId }
      );
      if (latestSubdistrictRef.current === subdistrictId && latestDistrictRef.current === districtId) {
        setVillages(res.villages || []);
      }
    } catch (err: any) {
      if (latestSubdistrictRef.current === subdistrictId) {
        setVillagesError(err?.message || 'Failed to load settlements');
      }
    } finally {
      if (latestSubdistrictRef.current === subdistrictId) {
        setLoadingVillages(false);
      }
    }
  }, [subdistricts.length]);

  useEffect(() => {
    loadVillages(value.districtId, value.subdistrictId);
  }, [value.districtId, value.subdistrictId, loadVillages]);

  // Cascading change handlers: reset dependent child selections immediately
  const handleStateChange = (item: { id?: string; name: string } | null) => {
    onChange({
      ...value,
      stateId: item?.id || undefined,
      stateName: item?.name || undefined,
      districtId: undefined,
      districtName: undefined,
      subdistrictId: undefined,
      subdistrictName: undefined,
      villageId: undefined,
      villageName: undefined,
      localityId: undefined,
      locality: undefined,
      manualDistrictName: undefined,
      manualTalukaName: undefined,
      manualVillageName: undefined,
      manualTownName: undefined,
      manualLocalityName: undefined,
    });
  };

  const handleDistrictChange = (item: { id?: string; name: string } | null) => {
    onChange({
      ...value,
      districtId: item?.id || undefined,
      districtName: item?.id ? item.name : undefined,
      manualDistrictName: item && !item.id ? item.name : undefined,
      subdistrictId: undefined,
      subdistrictName: undefined,
      villageId: undefined,
      villageName: undefined,
      localityId: undefined,
      locality: undefined,
      manualTalukaName: undefined,
      manualVillageName: undefined,
      manualTownName: undefined,
      manualLocalityName: undefined,
    });
  };

  const handleSubdistrictChange = (item: { id?: string; name: string } | null) => {
    onChange({
      ...value,
      subdistrictId: item?.id || undefined,
      subdistrictName: item?.id ? item.name : undefined,
      manualTalukaName: item && !item.id ? item.name : undefined,
      villageId: undefined,
      villageName: undefined,
      localityId: undefined,
      manualVillageName: undefined,
      manualTownName: undefined,
    });
  };

  const handleVillageChange = (item: { id?: string; name: string } | null) => {
    onChange({
      ...value,
      villageId: item?.id || undefined,
      villageName: item?.id ? item.name : undefined,
      manualVillageName: item && !item.id ? item.name : value.manualVillageName,
    });
  };

  const gridClass =
    layout === 'horizontal'
      ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3'
      : layout === 'stacked'
      ? 'space-y-3'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';

  return (
    <div className={`space-y-3 ${className}`}>
      <div className={gridClass}>
        {/* 1. State / Union Territory */}
        <SearchableSelect
          label="State / Union Territory"
          placeholder={defaultAllIndia ? 'All India' : 'Select State / UT'}
          loading={loadingStates}
          error={statesError}
          onRetry={loadStates}
          items={states.map((s) => ({
            id: s.id,
            name: s.name,
            badge: s.type === 'UT' ? 'UT' : undefined,
            searchKeywords: [s.code, s.nameLocal].filter(Boolean).join(' '),
          }))}
          selectedId={value.stateId}
          selectedLabelFallback={value.stateName}
          onSelect={handleStateChange}
          icon={<Compass className="w-3.5 h-3.5 text-blue-600" />}
        />

        {/* 2. District */}
        <SearchableSelect
          label="District"
          placeholder={value.stateId ? 'Select District' : 'Select State first'}
          disabled={!value.stateId}
          loading={loadingDistricts}
          error={districtsError}
          onRetry={() => loadDistricts(value.stateId)}
          items={districts.map((d) => ({
            id: d.id,
            name: d.name,
            badge: d.region || undefined,
            searchKeywords: [d.aliases, d.nameLocal, d.region, d.lgdCode].filter(Boolean).join(' '),
          }))}
          selectedId={value.districtId}
          selectedLabelFallback={value.districtName || value.manualDistrictName}
          allowCustom={allowManualFallback}
          onRequestManual={allowManualFallback ? () => setShowManualPanel(true) : undefined}
          onSelect={handleDistrictChange}
          icon={<MapIcon className="w-3.5 h-3.5 text-indigo-600" />}
        />

        {/* 3. Taluka / Tehsil / Subdistrict */}
        <SearchableSelect
          label="Taluka / Tehsil / Subdistrict"
          placeholder={
            value.districtId
              ? subdistricts.length > 0
                ? 'Select Taluka / Tehsil'
                : 'No taluka divisions (optional)'
              : 'Select District first'
          }
          disabled={!value.districtId}
          loading={loadingSubdistricts}
          error={subdistrictsError}
          onRetry={() => loadSubdistrictsAndLocalities(value.districtId)}
          allowCustom={true}
          emptyMessage={
            value.districtId
              ? 'No rural talukas in LGD for this district. You may skip or enter manually.'
              : undefined
          }
          items={subdistricts.map((s) => ({
            id: s.id,
            name: s.name,
            searchKeywords: [s.aliases, s.nameLocal, s.lgdCode].filter(Boolean).join(' '),
          }))}
          selectedId={value.subdistrictId}
          selectedLabelFallback={value.subdistrictName || value.manualTalukaName}
          onRequestManual={allowManualFallback ? () => setShowManualPanel(true) : undefined}
          onSelect={handleSubdistrictChange}
          icon={<Landmark className="w-3.5 h-3.5 text-emerald-600" />}
        />

        {/* 4. City / Town / Village */}
        <SearchableSelect
          label="City / Town / Village"
          placeholder={
            value.districtId
              ? villages.length > 0
                ? 'Select City or Village'
                : 'Enter City / Town / Village'
              : 'Select District first'
          }
          disabled={!value.districtId}
          loading={loadingVillages}
          error={villagesError}
          onRetry={() => loadVillages(value.districtId, value.subdistrictId)}
          allowCustom={true}
          emptyMessage="Type your city, town, or village name above to enter manually."
          items={villages.map((v) => ({
            id: v.id,
            name: v.name,
            badge: v.isUrban ? 'City/Town' : 'Village',
            searchKeywords: [v.nameLocal, v.lgdCode].filter(Boolean).join(' '),
          }))}
          selectedId={value.villageId}
          selectedLabelFallback={value.villageName || value.manualVillageName}
          onRequestManual={allowManualFallback ? () => setShowManualPanel(true) : undefined}
          onSelect={handleVillageChange}
          icon={<Building2 className="w-3.5 h-3.5 text-amber-600" />}
        />

        {/* 5. Locality / Area (Controlled manual entry + verified locality quick-pick) */}
        {showLocalityInput && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                Locality / Area
              </span>
              {value.locality && (
                <button
                  type="button"
                  onClick={() => onChange({ ...value, localityId: undefined, locality: '' })}
                  className="text-[10px] text-slate-400 hover:text-rose-600 font-normal normal-case flex items-center gap-0.5"
                >
                  <X className="w-2.5 h-2.5" /> Clear
                </button>
              )}
            </label>
            <input
              type="text"
              list={localityOptions.length > 0 ? 'hf-locality-suggestions' : undefined}
              value={value.locality || ''}
              onChange={(e) => {
                const typed = e.target.value;
                const matched = localityOptions.find(
                  (l) => l.name.toLowerCase() === typed.trim().toLowerCase()
                );
                onChange({
                  ...value,
                  locality: typed,
                  localityId: matched ? matched.id : undefined,
                  postalCode: matched?.pincode && !value.postalCode ? matched.pincode : value.postalCode,
                });
              }}
              placeholder="e.g. CIDCO, Taroda Naka, Jawahar Nagar"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 placeholder:text-slate-400"
            />
            {localityOptions.length > 0 && (
              <datalist id="hf-locality-suggestions">
                {localityOptions.map((loc) => (
                  <option key={loc.id} value={loc.name} />
                ))}
              </datalist>
            )}
          </div>
        )}

        {/* 6. PIN Code (Optional) */}
        {showPincodeInput && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              PIN Code
            </label>
            <input
              type="text"
              maxLength={6}
              value={value.postalCode || ''}
              onChange={(e) => {
                const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                onChange({ ...value, postalCode: pin });
              }}
              placeholder="e.g. 431603 or 411045"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 placeholder:text-slate-400"
            />
          </div>
        )}
      </div>

      {/* Other / Location Not Found? Manual Entry Option */}
      {allowManualFallback && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowManualPanel((prev) => !prev)}
              className="text-xs font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              {showManualPanel ? 'Hide Manual Location Fields' : 'Other / Location Not Found?'}
            </button>
            {hasAnyManual && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                UNVERIFIED Location (Pending Admin Verification)
              </span>
            )}
          </div>

          {showManualPanel && (
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Enter Missing Location Details (Retains Valid Parent Selections)
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Fill only the level(s) missing from the dropdowns above. Original spelling is preserved and marked{' '}
                    <strong>UNVERIFIED</strong> until admin review.
                  </p>
                </div>
                {hasAnyManual && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        manualDistrictName: undefined,
                        manualTalukaName: undefined,
                        manualVillageName: undefined,
                        manualTownName: undefined,
                        manualLocalityName: undefined,
                      })
                    }
                    className="text-[11px] text-rose-600 hover:text-rose-700 font-semibold"
                  >
                    Clear Manual Fields
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* Manual District (only editable if District wasn't picked, or user overrides) */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Manual District Name {value.districtId ? '(Verified above)' : '(if missing)'}
                  </label>
                  <input
                    type="text"
                    value={value.districtId ? value.districtName || '' : value.manualDistrictName || ''}
                    disabled={Boolean(value.districtId)}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        districtId: undefined,
                        districtName: undefined,
                        manualDistrictName: e.target.value,
                      })
                    }
                    placeholder="Enter missing District name"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                {/* Manual Taluka / Tehsil */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Manual Taluka / Tehsil {value.subdistrictId ? '(Verified above)' : '(if missing)'}
                  </label>
                  <input
                    type="text"
                    value={value.subdistrictId ? value.subdistrictName || '' : value.manualTalukaName || ''}
                    disabled={Boolean(value.subdistrictId)}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        subdistrictId: undefined,
                        subdistrictName: undefined,
                        manualTalukaName: e.target.value,
                      })
                    }
                    placeholder="Enter missing Taluka / Tehsil"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                {/* Manual Village Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Manual Village Name {value.villageId ? '(Verified above)' : '(if missing)'}
                  </label>
                  <input
                    type="text"
                    value={value.villageId ? value.villageName || '' : value.manualVillageName || ''}
                    disabled={Boolean(value.villageId)}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        villageId: undefined,
                        villageName: undefined,
                        manualVillageName: e.target.value,
                      })
                    }
                    placeholder="e.g. Dhanora Bk"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                {/* Manual Town Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Manual Town Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={value.manualTownName || ''}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        manualTownName: e.target.value,
                      })
                    }
                    placeholder="Enter Town name if applicable"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs"
                  />
                </div>

                {/* Manual Locality / Area Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Manual Locality / Area Name
                  </label>
                  <input
                    type="text"
                    value={value.manualLocalityName || ''}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        localityId: undefined,
                        manualLocalityName: e.target.value,
                      })
                    }
                    placeholder="e.g. Shivaji Chowk East"
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs"
                  />
                </div>

                {/* Optional PIN code */}
                {showPincodeInput && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      PIN Code (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={value.postalCode || ''}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          postalCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        })
                      }
                      placeholder="e.g. 431603"
                      className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs font-mono"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Breadcrumb preview for current selection */}
      {(value.stateName ||
        value.districtName ||
        value.manualDistrictName ||
        value.subdistrictName ||
        value.manualTalukaName ||
        value.villageName ||
        value.manualVillageName ||
        value.manualTownName ||
        value.manualLocalityName ||
        value.locality) && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 bg-slate-50 border border-slate-200/60 px-3 py-1.5 rounded-xl flex-wrap">
          <span className="font-semibold text-slate-700">Selected Location:</span>
          {(value.manualLocalityName || value.locality) && (
            <span className="text-rose-700 font-medium">
              {value.manualLocalityName || value.locality} →
            </span>
          )}
          {(value.villageName || value.manualVillageName || value.manualTownName) && (
            <span className="text-blue-700 font-medium">
              {value.villageName || value.manualTownName || value.manualVillageName}
              {!value.villageName && (value.manualVillageName || value.manualTownName) ? ' (Unverified)' : ''} →
            </span>
          )}
          {(value.subdistrictName || value.manualTalukaName) && (
            <span className="text-slate-700">
              {value.subdistrictName || value.manualTalukaName} Taluka
              {!value.subdistrictName && value.manualTalukaName ? ' (Unverified)' : ''} →
            </span>
          )}
          {(value.districtName || value.manualDistrictName) && (
            <span className="text-slate-700">
              {value.districtName || value.manualDistrictName}
              {!value.districtName && value.manualDistrictName ? ' (Unverified)' : ''} →
            </span>
          )}
          {value.stateName && (
            <span className="font-semibold text-slate-900">{value.stateName}</span>
          )}
          {value.postalCode && (
            <span className="font-mono text-slate-500">({value.postalCode})</span>
          )}
        </div>
      )}
    </div>
  );
};

export default CascadingLocationSelector;
