import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Building,
  MapPin,
  IndianRupee,
  Bed,
  Check,
  Upload,
  ArrowRight,
  ArrowLeft,
  X,
  PlusCircle,
  AlertCircle,
  Eye,
  Shield,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { propertyApi, commonApi, resolveImageUrl, FALLBACK_PROPERTY_IMAGE } from '../../services/api';
import { LocationPicker } from '../../components/map/LocationPicker';
import {
  CascadingLocationSelector,
  CascadingLocationValue,
} from '../../components/location/CascadingLocationSelector';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { Amenity } from '../../types';

export const CreateListingPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const initialId = id || searchParams.get('draftId') || searchParams.get('id') || null;

  const [propertyId, setPropertyId] = useState<string | null>(initialId);
  const [isDraftListing, setIsDraftListing] = useState<boolean>(false);
  const [loadingListing, setLoadingListing] = useState<boolean>(false);
  const [draftSavedBanner, setDraftSavedBanner] = useState<string | null>(null);

  // Wizard Step: 1 = Basic, 2 = Location, 3 = Pricing & Specs, 4 = Amenities & Photos
  const [step, setStep] = useState(1);

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [propertyType, setPropertyType] = useState('APARTMENT');
  const [availableFrom, setAvailableFrom] = useState(new Date().toISOString().split('T')[0]);

  // India-Wide Cascading Location Hierarchy State
  const [locationHierarchy, setLocationHierarchy] = useState<CascadingLocationValue>({
    stateId: undefined,
    stateName: '',
    districtId: undefined,
    districtName: '',
    subdistrictId: undefined,
    subdistrictName: '',
    villageId: undefined,
    villageName: '',
    locality: '',
    postalCode: '',
  });

  // Location
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState(12.9716);
  const [longitude, setLongitude] = useState(77.5946);

  // Pricing & Specs
  const [monthlyRent, setMonthlyRent] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [bedrooms, setBedrooms] = useState(2);
  const [bathrooms, setBathrooms] = useState(2);
  const [area, setArea] = useState('');
  const [furnishing, setFurnishing] = useState('SEMI_FURNISHED');

  // PG & Accommodation State
  const [accommodationType, setAccommodationType] = useState('ANY');
  const [pgSharingType, setPgSharingType] = useState('SINGLE');
  const [pgGender, setPgGender] = useState('CO_LIVING');
  const [pgFoodIncluded, setPgFoodIncluded] = useState(false);
  const [pgFoodType, setPgFoodType] = useState('BOTH');
  const [pgTotalBeds, setPgTotalBeds] = useState('');
  const [pgAvailableBeds, setPgAvailableBeds] = useState('');
  const [pgAttachedBathroom, setPgAttachedBathroom] = useState(false);
  const [pgRules, setPgRules] = useState('');

  // Amenities & Images
  const [allAmenities, setAllAmenities] = useState<Amenity[]>([]);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<string[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);

  // Private Home Energy Bill State
  const [energyBillFile, setEnergyBillFile] = useState<File | null>(null);
  const [energyBillPreview, setEnergyBillPreview] = useState<string | null>(null);
  const [energyBillUrl, setEnergyBillUrl] = useState<string | null>(null);
  const [uploadingEnergyBill, setUploadingEnergyBill] = useState(false);
  const [energyBillError, setEnergyBillError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    commonApi
      .getAmenities()
      .then((res) => setAllAmenities(res.amenities || []))
      .catch((err) => console.error(err));
  }, []);

  // Pre-populate if editing an existing draft or listing
  useEffect(() => {
    if (propertyId) {
      setLoadingListing(true);
      propertyApi
        .getPropertyById(propertyId)
        .then((res) => {
          const p = res.property;
          if (p) {
            setTitle(p.title || '');
            setDescription(p.description || '');
            setPropertyType(p.propertyType || 'APARTMENT');
            if (p.availableFrom) {
              setAvailableFrom(new Date(p.availableFrom).toISOString().split('T')[0]);
            }
            setAddress(p.address && p.address !== 'Draft address pending' ? p.address : '');
            setLocality(p.locality && p.locality !== 'Draft locality' ? p.locality : '');
            setCity(p.city && p.city !== 'Draft city' ? p.city : '');
            setState(p.state && p.state !== 'Draft state' ? p.state : '');
            setPostalCode(p.postalCode && p.postalCode !== '000000' ? p.postalCode : '');
            if (p.latitude) setLatitude(p.latitude);
            if (p.longitude) setLongitude(p.longitude);
            if (p.monthlyRent !== undefined && Number(p.monthlyRent) > 0) {
              setMonthlyRent(String(Number(p.monthlyRent)));
            }
            if (p.securityDeposit !== undefined && Number(p.securityDeposit) >= 0) {
              setSecurityDeposit(String(Number(p.securityDeposit)));
            }
            if (p.bedrooms) setBedrooms(p.bedrooms);
            if (p.bathrooms) setBathrooms(p.bathrooms);
            if (p.area && Number(p.area) > 0) setArea(String(p.area));
            if (p.furnishing) setFurnishing(p.furnishing);
            if (p.accommodationType) setAccommodationType(p.accommodationType);
            if (p.pgSharingType) setPgSharingType(p.pgSharingType);
            if (p.pgGender) setPgGender(p.pgGender);
            if (p.pgFoodIncluded !== undefined) setPgFoodIncluded(p.pgFoodIncluded);
            if (p.pgFoodType) setPgFoodType(p.pgFoodType);
            if (p.pgTotalBeds) setPgTotalBeds(String(p.pgTotalBeds));
            if (p.pgAvailableBeds !== undefined && p.pgAvailableBeds !== null) setPgAvailableBeds(String(p.pgAvailableBeds));
            if (p.pgAttachedBathroom !== undefined) setPgAttachedBathroom(p.pgAttachedBathroom);
            if (p.pgRules) setPgRules(p.pgRules);
            if (p.status === 'DRAFT') setIsDraftListing(true);

            if (p.amenities && p.amenities.length > 0) {
              setSelectedAmenityIds(
                p.amenities.map((a: any) => a.amenityId || a.amenity?.id || a.id).filter(Boolean)
              );
            }
            if (p.images && p.images.length > 0) {
              setImageUrls(p.images.map((img: any) => img.url));
            }
            if (p.energyBillUrl) {
              setEnergyBillUrl(p.energyBillUrl);
            }
            if (
              p.stateId ||
              p.districtId ||
              p.subdistrictId ||
              p.villageId ||
              p.localityId ||
              p.manualDistrictName ||
              p.manualTalukaName ||
              p.manualVillageName ||
              p.manualTownName ||
              p.manualLocalityName
            ) {
              setLocationHierarchy({
                stateId: p.stateId || undefined,
                stateName: p.stateRel?.name || p.state || '',
                districtId: p.districtId || undefined,
                districtName: p.districtRel?.name || '',
                subdistrictId: p.subdistrictId || undefined,
                subdistrictName: p.subdistrictRel?.name || '',
                villageId: p.villageId || undefined,
                villageName: p.villageRel?.name || (p.city && p.city !== 'Draft city' && !p.manualVillageName ? p.city : ''),
                localityId: p.localityId || undefined,
                locality: p.locality && p.locality !== 'Draft locality' && !p.manualLocalityName ? p.locality : '',
                postalCode: p.postalCode && p.postalCode !== '000000' ? p.postalCode : '',
                manualDistrictName: p.manualDistrictName || undefined,
                manualTalukaName: p.manualTalukaName || undefined,
                manualVillageName: p.manualVillageName || undefined,
                manualTownName: p.manualTownName || undefined,
                manualLocalityName: p.manualLocalityName || undefined,
              });
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load existing property:', err);
          setError('Could not load existing listing details.');
        })
        .finally(() => setLoadingListing(false));
    }
  }, [propertyId]);

  const handleLocationChange = (lat: number, lng: number, addr?: string) => {
    setLatitude(lat);
    setLongitude(lng);
    if (addr && !address) {
      setAddress(addr);
    }
  };

  const toggleAmenity = (id: string) => {
    setSelectedAmenityIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    e.target.value = '';

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    const invalidFile = files.find((f) => !validTypes.includes(f.type));
    if (invalidFile) {
      setError(`Unsupported file format (${invalidFile.name}). Please upload JPG, PNG, or WebP images.`);
      return;
    }

    const oversizedFile = files.find((f) => f.size > 5 * 1024 * 1024);
    if (oversizedFile) {
      setError(`File "${oversizedFile.name}" exceeds the 5MB limit.`);
      return;
    }

    if (imageUrls.length + files.length > 10) {
      setError('You can upload a maximum of 10 photos per property.');
      return;
    }

    // Upload to server / persistent cloud storage
    setError(null);
    setUploadingImages(true);
    try {
      const res = await propertyApi.uploadImages(files);
      if (res.images && res.images.length > 0) {
        const uploadedUrls = res.images.map((img) => img.url);
        setImageFiles((prev) => [...prev, ...files]);
        setImagePreviews((prev) => [...prev, ...uploadedUrls]);
        setImageUrls((prev) => [...prev, ...uploadedUrls]);
      }
    } catch (err: any) {
      setError(
        err?.message ||
          'Image upload failed. Please verify image format/size (JPG, PNG, WebP max 5MB) and persistent storage availability.'
      );
    } finally {
      setUploadingImages(false);
    }
  };

  const handleEnergyBillFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setEnergyBillError(null);

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      setEnergyBillError('Invalid format. Please upload JPG, JPEG, PNG, or WebP.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setEnergyBillError('Document exceeds 5MB maximum file size.');
      return;
    }

    setEnergyBillFile(file);
    setEnergyBillPreview(URL.createObjectURL(file));

    setUploadingEnergyBill(true);
    try {
      const res = await propertyApi.uploadEnergyBill(file);
      if (res.energyBillUrl) {
        setEnergyBillUrl(res.energyBillUrl);
      }
    } catch (err: any) {
      setEnergyBillError(err.message || 'Failed to upload energy bill.');
    } finally {
      setUploadingEnergyBill(false);
    }
  };

  const handleRemoveEnergyBill = () => {
    setEnergyBillFile(null);
    setEnergyBillPreview(null);
    setEnergyBillUrl(null);
    setEnergyBillError(null);
  };

  // Save Draft: Validates only minimal identifying fields and prevents duplicate listings
  const handleSaveDraft = async () => {
    setError(null);
    setDraftSavedBanner(null);
    setLoading(true);

    try {
      const resolvedState = locationHierarchy.stateName || state || '';
      const resolvedCity =
        locationHierarchy.villageName ||
        locationHierarchy.manualTownName ||
        locationHierarchy.manualVillageName ||
        locationHierarchy.districtName ||
        locationHierarchy.manualDistrictName ||
        city ||
        '';
      const resolvedLocality =
        locationHierarchy.locality ||
        locationHierarchy.manualLocalityName ||
        locality ||
        locationHierarchy.subdistrictName ||
        locationHierarchy.manualTalukaName ||
        '';
      const resolvedPostalCode = locationHierarchy.postalCode || postalCode || '';

      const payload: any = {
        title: title.trim() || 'Untitled Draft',
        description: description.trim() || '',
        propertyType,
        address: address.trim() || '',
        locality: resolvedLocality.trim() || '',
        city: resolvedCity.trim() || '',
        state: resolvedState.trim() || '',
        postalCode: resolvedPostalCode.trim() || '',
        stateId: propertyId ? (locationHierarchy.stateId || null) : (locationHierarchy.stateId || undefined),
        districtId: propertyId ? (locationHierarchy.districtId || null) : (locationHierarchy.districtId || undefined),
        subdistrictId: propertyId ? (locationHierarchy.subdistrictId || null) : (locationHierarchy.subdistrictId || undefined),
        villageId: propertyId ? (locationHierarchy.villageId || null) : (locationHierarchy.villageId || undefined),
        localityId: propertyId ? (locationHierarchy.localityId || null) : (locationHierarchy.localityId || undefined),
        manualDistrictName: propertyId
          ? (locationHierarchy.manualDistrictName?.trim() || null)
          : (locationHierarchy.manualDistrictName?.trim() || undefined),
        manualTalukaName: propertyId
          ? (locationHierarchy.manualTalukaName?.trim() || null)
          : (locationHierarchy.manualTalukaName?.trim() || undefined),
        manualVillageName: propertyId
          ? (locationHierarchy.manualVillageName?.trim() || null)
          : (locationHierarchy.manualVillageName?.trim() || undefined),
        manualTownName: propertyId
          ? (locationHierarchy.manualTownName?.trim() || null)
          : (locationHierarchy.manualTownName?.trim() || undefined),
        manualLocalityName: propertyId
          ? (locationHierarchy.manualLocalityName?.trim() || null)
          : (locationHierarchy.manualLocalityName?.trim() || undefined),
        latitude,
        longitude,
        monthlyRent: monthlyRent ? Number(monthlyRent) : 0,
        securityDeposit: securityDeposit ? Number(securityDeposit) : 0,
        bedrooms: Number(bedrooms) || 1,
        bathrooms: Number(bathrooms) || 1,
        area: area ? Number(area) : 0,
        furnishing,
        availableFrom: availableFrom || new Date().toISOString().split('T')[0],
        status: 'DRAFT',
        amenityIds: selectedAmenityIds,
        imageUrls: imageUrls.length > 0 ? imageUrls : [],
        energyBillUrl: energyBillUrl || undefined,
        accommodationType,
        pgSharingType: propertyType === 'PG' ? pgSharingType : undefined,
        pgGender: propertyType === 'PG' ? pgGender : undefined,
        pgFoodIncluded: propertyType === 'PG' ? pgFoodIncluded : false,
        pgFoodType: propertyType === 'PG' && pgFoodIncluded ? pgFoodType : undefined,
        pgTotalBeds: propertyType === 'PG' && pgTotalBeds ? Number(pgTotalBeds) : undefined,
        pgAvailableBeds: propertyType === 'PG' && pgAvailableBeds ? Number(pgAvailableBeds) : (pgTotalBeds ? Number(pgTotalBeds) : undefined),
        pgAttachedBathroom: propertyType === 'PG' ? pgAttachedBathroom : false,
        pgRules: propertyType === 'PG' ? pgRules : undefined,
      };

      if (propertyId) {
        // Update existing draft to avoid duplicates
        await propertyApi.updateProperty(propertyId, payload);
      } else {
        // Create new draft and track ID
        const res = await propertyApi.createProperty(payload);
        if (res?.property?.id) {
          setPropertyId(res.property.id);
          setIsDraftListing(true);
          window.history.replaceState(null, '', `/dashboard/owner/edit-listing/${res.property.id}`);
        }
      }

      setDraftSavedBanner(
        `Draft saved successfully at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}! Your entered progress is safe in the database.`
      );
    } catch (err: any) {
      setError(err.message || 'Failed to save listing draft. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  // List Now: Strictly validates all required publishing fields and submits live listing
  const handlePublishListing = async () => {
    setError(null);
    setDraftSavedBanner(null);

    // Essential Field Validations for Publishing (no arbitrary min word/character restrictions)
    if (!title.trim()) {
      setError('Property listing title is required.');
      setStep(1);
      return;
    }
    if (title.trim().length > 150) {
      setError('Listing title cannot exceed 150 characters.');
      setStep(1);
      return;
    }

    if (!description.trim()) {
      setError('Property description is required.');
      setStep(1);
      return;
    }
    if (description.trim().length > 5000) {
      setError('Property description cannot exceed 5000 characters.');
      setStep(1);
      return;
    }

    const resolvedState = locationHierarchy.stateName || state || '';
    const resolvedCity =
      locationHierarchy.villageName ||
      locationHierarchy.manualTownName ||
      locationHierarchy.manualVillageName ||
      locationHierarchy.districtName ||
      locationHierarchy.manualDistrictName ||
      city ||
      '';
    const resolvedLocality =
      locationHierarchy.locality ||
      locationHierarchy.manualLocalityName ||
      locality ||
      locationHierarchy.subdistrictName ||
      locationHierarchy.manualTalukaName ||
      '';
    const resolvedPostalCode = locationHierarchy.postalCode || postalCode || '';

    if (!address.trim()) {
      setError('Property address is required.');
      setStep(2);
      return;
    }
    if (address.trim().length > 500) {
      setError('Property address cannot exceed 500 characters.');
      setStep(2);
      return;
    }

    if (!resolvedState.trim()) {
      setError('Please select or enter the State / Union Territory.');
      setStep(2);
      return;
    }

    if (!resolvedCity.trim()) {
      setError('Please select or enter the District / City / Town / Village.');
      setStep(2);
      return;
    }

    if (!resolvedLocality.trim()) {
      setError('Locality / Village / neighborhood area name is required.');
      setStep(2);
      return;
    }

    if (resolvedPostalCode.trim() && resolvedPostalCode.trim().length < 4) {
      setError('PIN / postal code must be at least 4 characters when provided.');
      setStep(2);
      return;
    }

    const rentVal = Number(monthlyRent);
    if (isNaN(rentVal) || rentVal <= 0) {
      setError('Expected monthly rent must be a positive number greater than ₹0.');
      setStep(3);
      return;
    }

    const depositVal = Number(securityDeposit);
    if (isNaN(depositVal) || depositVal < 0) {
      setError('Security deposit cannot be negative.');
      setStep(3);
      return;
    }

    const areaVal = Number(area);
    if (isNaN(areaVal) || areaVal <= 0) {
      setError('Floor area must be a positive number in square feet.');
      setStep(3);
      return;
    }

    if (uploadingImages || uploadingEnergyBill) {
      setError('Please wait for file uploads to complete before publishing.');
      setStep(4);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        propertyType,
        address: address.trim(),
        locality: resolvedLocality.trim(),
        city: resolvedCity.trim(),
        state: resolvedState.trim(),
        postalCode: resolvedPostalCode.trim(),
        stateId: propertyId ? (locationHierarchy.stateId || null) : (locationHierarchy.stateId || undefined),
        districtId: propertyId ? (locationHierarchy.districtId || null) : (locationHierarchy.districtId || undefined),
        subdistrictId: propertyId ? (locationHierarchy.subdistrictId || null) : (locationHierarchy.subdistrictId || undefined),
        villageId: propertyId ? (locationHierarchy.villageId || null) : (locationHierarchy.villageId || undefined),
        localityId: propertyId ? (locationHierarchy.localityId || null) : (locationHierarchy.localityId || undefined),
        manualDistrictName: propertyId
          ? (locationHierarchy.manualDistrictName?.trim() || null)
          : (locationHierarchy.manualDistrictName?.trim() || undefined),
        manualTalukaName: propertyId
          ? (locationHierarchy.manualTalukaName?.trim() || null)
          : (locationHierarchy.manualTalukaName?.trim() || undefined),
        manualVillageName: propertyId
          ? (locationHierarchy.manualVillageName?.trim() || null)
          : (locationHierarchy.manualVillageName?.trim() || undefined),
        manualTownName: propertyId
          ? (locationHierarchy.manualTownName?.trim() || null)
          : (locationHierarchy.manualTownName?.trim() || undefined),
        manualLocalityName: propertyId
          ? (locationHierarchy.manualLocalityName?.trim() || null)
          : (locationHierarchy.manualLocalityName?.trim() || undefined),
        latitude,
        longitude,
        monthlyRent: rentVal,
        securityDeposit: depositVal,
        bedrooms: Number(bedrooms) || 1,
        bathrooms: Number(bathrooms) || 1,
        area: areaVal,
        furnishing,
        availableFrom: availableFrom || new Date().toISOString().split('T')[0],
        status: 'AVAILABLE',
        amenityIds: selectedAmenityIds,
        imageUrls,
        energyBillUrl: energyBillUrl || undefined,
        accommodationType,
        pgSharingType: propertyType === 'PG' ? pgSharingType : undefined,
        pgGender: propertyType === 'PG' ? pgGender : undefined,
        pgFoodIncluded: propertyType === 'PG' ? pgFoodIncluded : false,
        pgFoodType: propertyType === 'PG' && pgFoodIncluded ? pgFoodType : undefined,
        pgTotalBeds: propertyType === 'PG' && pgTotalBeds ? Number(pgTotalBeds) : undefined,
        pgAvailableBeds: propertyType === 'PG' && pgAvailableBeds ? Number(pgAvailableBeds) : (pgTotalBeds ? Number(pgTotalBeds) : undefined),
        pgAttachedBathroom: propertyType === 'PG' ? pgAttachedBathroom : false,
        pgRules: propertyType === 'PG' ? pgRules : undefined,
      };

      if (propertyId) {
        await propertyApi.updateProperty(propertyId, payload);
      } else {
        await propertyApi.createProperty(payload);
      }

      alert('Listing published successfully! It is now live on Explore Rentals.');
      navigate('/dashboard/owner');
    } catch (err: any) {
      setError(err.message || 'Failed to publish property listing.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-50 min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard/owner"
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Link>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {propertyId ? 'Edit Rental Property' : 'List Your Property (Zero Brokerage)'}
              </h1>
              {propertyId && (
                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-md">
                  {isDraftListing ? 'Saved Draft' : 'Listing'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Reach thousands of verified tenants across India with zero brokerage fees.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleSaveDraft}
              className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
              title="Save current progress as draft without publishing"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              Save Draft
            </button>
          </div>
        </div>

        {/* Feedback Banners */}
        {draftSavedBanner && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{draftSavedBanner}</span>
            </div>
            <Link
              to="/dashboard/owner"
              className="text-xs font-bold text-emerald-700 hover:underline shrink-0 ml-4"
            >
              Dashboard →
            </Link>
          </div>
        )}

        {loadingListing && (
          <div className="p-4 bg-blue-50 border border-blue-200 text-blue-700 rounded-2xl text-xs flex items-center gap-2">
            <LoadingSpinner size="sm" />
            <span>Loading listing details from database...</span>
          </div>
        )}

        {/* Wizard Stepper Header */}
        <div className="grid grid-cols-4 gap-2">
          {['1. Basic Info', '2. Location', '3. Pricing & Specs', '4. Photos & Features'].map(
            (label, idx) => (
              <div
                key={label}
                className={`p-3 rounded-2xl border text-center transition ${
                  step === idx + 1
                    ? 'border-blue-600 bg-white shadow-xs font-bold text-blue-600'
                    : step > idx + 1
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-gray-200 bg-gray-100/70 text-gray-400'
                }`}
              >
                <span className="text-xs">{label}</span>
              </div>
            )
          )}
        </div>

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step Forms */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-200 shadow-sm space-y-6">
          {/* STEP 1: Basic Information */}
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="font-bold text-base text-slate-900">Step 1: Property Overview</h3>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Listing Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Spacious 2 BHK with Balcony in Indiranagar"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Property Type *
                </label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                >
                  <option value="APARTMENT">Apartment / Flat</option>
                  <option value="INDEPENDENT_HOUSE">Independent House / Builder Floor</option>
                  <option value="VILLA">Gated Villa</option>
                  <option value="STUDIO">1 RK / Studio</option>
                  <option value="PENTHOUSE">Penthouse</option>
                  <option value="PG">PG / Paying Guest / Co-Living</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Detailed Description *
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your property, ventilation, metro proximity, preferred tenant type (families/bachelors), etc."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Available From Date
                </label>
                <input
                  type="date"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSaveDraft}
                  className="px-4 py-2.5 border border-gray-300 hover:bg-gray-50 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!title.trim() || !description.trim()) {
                      setError('Please provide a listing title and description.');
                      return;
                    }
                    setError(null);
                    setStep(2);
                  }}
                  className="px-6 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                >
                  Next: Location Details <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Location */}
          {step === 2 && (
            <div className="space-y-4">
              <h3 className="font-bold text-base text-slate-900">Step 2: Location & Address</h3>

              {/* India-Wide Cascading Administrative Location Selector */}
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Select Administrative Location (All India)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    State → District → Taluka → Village / City
                  </span>
                </div>

                <CascadingLocationSelector
                  value={locationHierarchy}
                  onChange={(val) => {
                    setLocationHierarchy(val);
                    setState(val.stateName || '');
                    setCity(
                      val.villageName ||
                        val.manualTownName ||
                        val.manualVillageName ||
                        val.districtName ||
                        val.manualDistrictName ||
                        ''
                    );
                    setLocality(val.locality || val.manualLocalityName || '');
                    setPostalCode(val.postalCode || '');
                  }}
                  layout="grid"
                  showLocalityInput={true}
                  showPincodeInput={true}
                  allowManualFallback={true}
                />
              </div>

              {/* Complete Address & Landmarks */}
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Complete Address & Nearby Landmark *
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Flat 302, Royal Residency, Opp. City Central Mall"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  required
                />
              </div>

              {/* Location Picker */}
              <div className="pt-2">
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Adjust Coordinates on Map (Drag Marker to Exact Location)
                </label>
                <LocationPicker
                  latitude={latitude}
                  longitude={longitude}
                  address={address}
                  onLocationChange={handleLocationChange}
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => { setError(null); setStep(1); }}
                  className="px-5 py-2 text-slate-600 text-xs font-semibold"
                >
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSaveDraft}
                    className="px-4 py-2.5 border border-gray-300 hover:bg-gray-50 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!address.trim()) {
                        setError('Please provide property address/building name.');
                        return;
                      }
                      setError(null);
                      setStep(3);
                    }}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                  >
                    Next: Pricing & Specs <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Pricing & Specs */}
          {step === 3 && (
            <div className="space-y-4">
              <h3 className="font-bold text-base text-slate-900">Step 3: Rental Pricing & Specifications</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Expected Monthly Rent (₹) *
                  </label>
                  <input
                    type="number"
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    placeholder="e.g. 35000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Security Deposit (₹) *
                  </label>
                  <input
                    type="number"
                    value={securityDeposit}
                    onChange={(e) => setSecurityDeposit(e.target.value)}
                    placeholder="e.g. 150000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Bedrooms (BHK)
                  </label>
                  <select
                    value={bedrooms}
                    onChange={(e) => setBedrooms(parseInt(e.target.value, 10))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} BHK
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Bathrooms
                  </label>
                  <select
                    value={bathrooms}
                    onChange={(e) => setBathrooms(parseInt(e.target.value, 10))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} Baths
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Floor Area (Sq. Ft.) *
                  </label>
                  <input
                    type="number"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="e.g. 1250"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Furnishing Status
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { value: 'FURNISHED', label: 'Furnished' },
                    { value: 'SEMI_FURNISHED', label: 'Semi-Furnished' },
                    { value: 'UNFURNISHED', label: 'Unfurnished' },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      onClick={() => setFurnishing(item.value)}
                      className={`p-3 rounded-2xl border text-xs font-bold transition ${
                        furnishing === item.value
                          ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                          : 'border-gray-200 hover:bg-gray-50 text-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* PG / Paying Guest Dedicated Specifications */}
              {propertyType === 'PG' && (
                <div className="p-5 bg-blue-50/70 rounded-3xl border border-blue-200/80 space-y-4 animate-in fade-in duration-200">
                  <h4 className="font-bold text-sm text-blue-950 flex items-center gap-2">
                    <Building className="w-4 h-4 text-blue-600" />
                    PG & Co-Living Specific Details
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Gender Suitability *
                      </label>
                      <select
                        value={pgGender}
                        onChange={(e) => setPgGender(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      >
                        <option value="CO_LIVING">Co-Living / Unisex (All Genders)</option>
                        <option value="MALE">Boys Only / Male</option>
                        <option value="FEMALE">Girls Only / Female</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Room Sharing Type *
                      </label>
                      <select
                        value={pgSharingType}
                        onChange={(e) => setPgSharingType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      >
                        <option value="SINGLE">Private (Single Room)</option>
                        <option value="DOUBLE">2 Sharing (Double)</option>
                        <option value="TRIPLE">3 Sharing (Triple)</option>
                        <option value="FOUR_PLUS">4+ Sharing</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Total Beds in Property
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={pgTotalBeds}
                        onChange={(e) => setPgTotalBeds(e.target.value)}
                        placeholder="e.g. 10"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Available Beds Now
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={pgAvailableBeds}
                        onChange={(e) => setPgAvailableBeds(e.target.value)}
                        placeholder="e.g. 3"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  {/* Meals / Food Included */}
                  <div className="space-y-2 pt-1 border-t border-blue-200/60">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pgFoodIncluded}
                        onChange={(e) => setPgFoodIncluded(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Food / Daily Meals Included in Rent
                      </span>
                    </label>

                    {pgFoodIncluded && (
                      <div className="pl-6">
                        <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                          Food Options Offered
                        </label>
                        <select
                          value={pgFoodType}
                          onChange={(e) => setPgFoodType(e.target.value)}
                          className="w-full sm:w-1/2 px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs"
                        >
                          <option value="VEG">Pure Vegetarian</option>
                          <option value="NON_VEG">Non-Vegetarian</option>
                          <option value="BOTH">Veg & Non-Veg Available</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Attached Washroom */}
                  <div className="pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pgAttachedBathroom}
                        onChange={(e) => setPgAttachedBathroom(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Attached Washroom / Bathroom
                      </span>
                    </label>
                  </div>

                  {/* PG & House Rules */}
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                      PG House Rules & Curfew
                    </label>
                    <textarea
                      rows={2}
                      value={pgRules}
                      onChange={(e) => setPgRules(e.target.value)}
                      placeholder="e.g. Gate closes at 10:30 PM, visitors allowed till 8 PM, 1 month notice period."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => { setError(null); setStep(2); }}
                  className="px-5 py-2 text-slate-600 text-xs font-semibold"
                >
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSaveDraft}
                    className="px-4 py-2.5 border border-gray-300 hover:bg-gray-50 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!monthlyRent || Number(monthlyRent) <= 0 || !area || Number(area) <= 0) {
                        setError('Please enter valid monthly rent and floor area.');
                        return;
                      }
                      setError(null);
                      setStep(4);
                    }}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                  >
                    Next: Amenities & Photos <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Amenities & Photos */}
          {step === 4 && (
            <div className="space-y-6">
              <h3 className="font-bold text-base text-slate-900">Step 4: Amenities & Photography</h3>

              {/* Amenities Grid */}
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-2">
                  Select Available Amenities
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {allAmenities.map((amenity) => (
                    <button
                      type="button"
                      key={amenity.id}
                      onClick={() => toggleAmenity(amenity.id)}
                      className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
                        selectedAmenityIds.includes(amenity.id)
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-gray-50 border-gray-200 text-slate-700 hover:bg-gray-100'
                      }`}
                    >
                      <span>{amenity.name}</span>
                      {selectedAmenityIds.includes(amenity.id) && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* PG / Paying Guest Dedicated Specifications */}
              {propertyType === 'PG' && (
                <div className="p-5 bg-blue-50/70 rounded-3xl border border-blue-200/80 space-y-4 animate-in fade-in duration-200">
                  <h4 className="font-bold text-sm text-blue-950 flex items-center gap-2">
                    <Building className="w-4 h-4 text-blue-600" />
                    PG & Co-Living Specific Details
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Gender Suitability *
                      </label>
                      <select
                        value={pgGender}
                        onChange={(e) => setPgGender(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      >
                        <option value="CO_LIVING">Co-Living / Unisex (All Genders)</option>
                        <option value="MALE">Boys Only / Male</option>
                        <option value="FEMALE">Girls Only / Female</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Room Sharing Type *
                      </label>
                      <select
                        value={pgSharingType}
                        onChange={(e) => setPgSharingType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      >
                        <option value="SINGLE">Private (Single Room)</option>
                        <option value="DOUBLE">2 Sharing (Double)</option>
                        <option value="TRIPLE">3 Sharing (Triple)</option>
                        <option value="FOUR_PLUS">4+ Sharing</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Total Beds in Property
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={pgTotalBeds}
                        onChange={(e) => setPgTotalBeds(e.target.value)}
                        placeholder="e.g. 10"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                        Available Beds Now
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={pgAvailableBeds}
                        onChange={(e) => setPgAvailableBeds(e.target.value)}
                        placeholder="e.g. 3"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  {/* Meals / Food Included */}
                  <div className="space-y-2 pt-1 border-t border-blue-200/60">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pgFoodIncluded}
                        onChange={(e) => setPgFoodIncluded(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Food / Daily Meals Included in Rent
                      </span>
                    </label>

                    {pgFoodIncluded && (
                      <div className="pl-6">
                        <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                          Food Options Offered
                        </label>
                        <select
                          value={pgFoodType}
                          onChange={(e) => setPgFoodType(e.target.value)}
                          className="w-full sm:w-1/2 px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs"
                        >
                          <option value="VEG">Pure Vegetarian</option>
                          <option value="NON_VEG">Non-Vegetarian</option>
                          <option value="BOTH">Veg & Non-Veg Available</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Attached Washroom */}
                  <div className="pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pgAttachedBathroom}
                        onChange={(e) => setPgAttachedBathroom(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Attached Washroom / Bathroom
                      </span>
                    </label>
                  </div>

                  {/* PG & House Rules */}
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                      PG House Rules & Curfew
                    </label>
                    <textarea
                      rows={2}
                      value={pgRules}
                      onChange={(e) => setPgRules(e.target.value)}
                      placeholder="e.g. Gate closes at 10:30 PM, visitors allowed till 8 PM, 1 month notice period."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Photos Uploader */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Property Photos (Max 10)
                </label>
                <div className="border-2 border-dashed border-gray-300 hover:border-blue-500 rounded-2xl p-6 text-center space-y-2 cursor-pointer bg-slate-50/50">
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageFileChange}
                    className="hidden"
                    id="photo-input"
                  />
                  <label htmlFor="photo-input" className="cursor-pointer space-y-2 block">
                    <Upload className="w-8 h-8 text-blue-600 mx-auto" />
                    <div className="text-sm font-bold text-slate-800">
                      Click to upload photos or drag & drop
                    </div>
                    <p className="text-xs text-slate-400">PNG, JPG, or WEBP up to 5MB each</p>
                  </label>
                </div>

                {uploadingImages && (
                  <div className="flex items-center gap-2 text-xs text-blue-600 font-semibold justify-center">
                    <LoadingSpinner size="sm" />
                    <span>Uploading images to secure storage...</span>
                  </div>
                )}

                {/* Previews */}
                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 pt-2">
                    {imageUrls.map((url, i) => (
                      <div key={i} className="relative aspect-video rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                        <img
                          src={resolveImageUrl(url)}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.src !== FALLBACK_PROPERTY_IMAGE) {
                              img.src = FALLBACK_PROPERTY_IMAGE;
                            }
                          }}
                          alt={`Property photo ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setImageUrls((prev) => prev.filter((_, idx) => idx !== i))}
                          className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded-full hover:bg-black/80"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Private Home Energy Bill Document Upload */}
              <div className="p-5 bg-gradient-to-br from-amber-50/70 to-orange-50/40 rounded-2xl border border-amber-200/80 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-700" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                        Home Energy Bill Photo (Optional)
                      </h4>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-1">
                      Upload a recent electricity or energy bill for this home to fast-track verification.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-900 font-bold text-[10px] rounded-md uppercase tracking-wider flex items-center gap-1 shrink-0">
                    <Shield className="w-3 h-3" /> Strictly Private
                  </span>
                </div>

                <div className="text-[11px] bg-white/80 p-3 rounded-xl border border-amber-100 text-slate-600 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Privacy Guarantee:</strong> This document is strictly confidential. It will <strong>never</strong> be displayed on public cards, in the gallery, or shown to tenants.
                  </span>
                </div>

                {energyBillError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{energyBillError}</span>
                  </div>
                )}

                {energyBillPreview || energyBillUrl ? (
                  <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-amber-200 shadow-xs">
                    <div className="flex items-center gap-3">
                      <img
                        src={energyBillPreview || energyBillUrl || ''}
                        alt="Energy Bill Preview"
                        className="w-14 h-14 rounded-lg object-cover border border-gray-200"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800">
                          {energyBillFile ? energyBillFile.name : 'Energy Bill Attached'}
                        </div>
                        <div className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Uploaded & Secured
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="replace-energy-bill"
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1 transition"
                      >
                        <RefreshCw className="w-3 h-3" /> Replace
                      </label>
                      <input
                        type="file"
                        id="replace-energy-bill"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleEnergyBillFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={handleRemoveEnergyBill}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Remove Document"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border border-dashed border-amber-300 hover:border-amber-500 rounded-xl p-4 text-center cursor-pointer bg-white/60 transition">
                    <input
                      type="file"
                      id="energy-bill-input"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleEnergyBillFileChange}
                      className="hidden"
                    />
                    <label htmlFor="energy-bill-input" className="cursor-pointer space-y-1 block">
                      <Upload className="w-6 h-6 text-amber-600 mx-auto" />
                      <div className="text-xs font-bold text-slate-800">
                        Upload Electricity / Energy Bill Photo
                      </div>
                      <p className="text-[11px] text-slate-400">JPG, PNG, or WebP up to 5MB</p>
                    </label>
                  </div>
                )}

                {uploadingEnergyBill && (
                  <div className="flex items-center gap-2 text-xs text-amber-700 font-semibold justify-center">
                    <LoadingSpinner size="sm" />
                    <span>Uploading private document securely...</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-6 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => { setError(null); setStep(3); }}
                  className="px-5 py-2 text-slate-600 text-xs font-semibold"
                >
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSaveDraft}
                    className="px-4 py-2.5 border border-gray-300 hover:bg-gray-50 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handlePublishListing}
                    className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-2 transition disabled:opacity-50"
                  >
                    {loading ? <LoadingSpinner size="sm" /> : <PlusCircle className="w-4 h-4" />}
                    Publish Listing Now
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
