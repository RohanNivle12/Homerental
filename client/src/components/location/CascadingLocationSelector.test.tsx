// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  CascadingLocationSelector,
  CascadingLocationValue,
} from './CascadingLocationSelector';
import { locationApi } from '../../services/api';

vi.mock('../../services/api', () => ({
  locationApi: {
    getStates: vi.fn(),
    getDistricts: vi.fn(),
    getSubdistricts: vi.fn(),
    getVillages: vi.fn(),
    getLocalities: vi.fn(),
  },
}));

const MH_STATES = [
  { id: 'state-mh', code: 'MH', name: 'Maharashtra', type: 'STATE' },
  { id: 'state-ka', code: 'KA', name: 'Karnataka', type: 'STATE' },
];

const MH_DISTRICTS = [
  { id: 'dist-nanded', stateId: 'state-mh', name: 'Nanded', region: 'Chhatrapati Sambhajinagar' },
  { id: 'dist-pune', stateId: 'state-mh', name: 'Pune', region: 'Pune' },
];

const NANDED_TALUKAS = [
  { id: 'tal-ardhapur', districtId: 'dist-nanded', name: 'Ardhapur' },
  { id: 'tal-bhokar', districtId: 'dist-nanded', name: 'Bhokar' },
  { id: 'tal-nanded', districtId: 'dist-nanded', name: 'Nanded' },
];

const ARDHAPUR_VILLAGES = [
  { id: 'vil-dabhad', subdistrictId: 'tal-ardhapur', name: 'Dabhad', isUrban: false },
];

function Wrapper({
  initial = {},
  allowManualFallback = false,
}: {
  initial?: CascadingLocationValue;
  allowManualFallback?: boolean;
}) {
  const [val, setVal] = useState<CascadingLocationValue>(initial);
  return (
    <div>
      <CascadingLocationSelector
        value={val}
        onChange={setVal}
        allowManualFallback={allowManualFallback}
      />
      <pre data-testid="state-debug">{JSON.stringify(val)}</pre>
    </div>
  );
}

describe('CascadingLocationSelector', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    (locationApi.getStates as any).mockResolvedValue({ states: MH_STATES });
    (locationApi.getDistricts as any).mockResolvedValue({ districts: MH_DISTRICTS });
    (locationApi.getSubdistricts as any).mockResolvedValue({ subdistricts: NANDED_TALUKAS });
    (locationApi.getVillages as any).mockResolvedValue({ villages: ARDHAPUR_VILLAGES });
    (locationApi.getLocalities as any).mockResolvedValue({ localities: [] });
  });

  it('cascades Maharashtra -> Nanded -> Ardhapur -> Dabhad and resets children when District/State changes', async () => {
    render(<Wrapper />);

    // Open State dropdown and select Maharashtra
    await waitFor(() => expect(locationApi.getStates).toHaveBeenCalled());
    fireEvent.click(screen.getByText('Select State / UT'));
    fireEvent.click(screen.getByText('Maharashtra'));

    // District dropdown loads Maharashtra districts
    await waitFor(() => expect(locationApi.getDistricts).toHaveBeenCalledWith('state-mh'));
    fireEvent.click(screen.getByText('Select District'));
    fireEvent.click(screen.getByText('Nanded'));

    // Taluka dropdown loads Nanded talukas
    await waitFor(() => expect(locationApi.getSubdistricts).toHaveBeenCalledWith('dist-nanded'));
    fireEvent.click(screen.getByText('Select Taluka / Tehsil'));
    fireEvent.click(screen.getByText('Ardhapur'));

    // Village dropdown loads Ardhapur villages
    await waitFor(() =>
      expect(locationApi.getVillages).toHaveBeenCalledWith({ subdistrictId: 'tal-ardhapur' })
    );
    fireEvent.click(screen.getByText('Select City or Village'));
    fireEvent.click(screen.getByText('Dabhad'));

    let parsed = JSON.parse(screen.getByTestId('state-debug').textContent || '{}');
    expect(parsed.stateId).toBe('state-mh');
    expect(parsed.districtId).toBe('dist-nanded');
    expect(parsed.subdistrictId).toBe('tal-ardhapur');
    expect(parsed.villageId).toBe('vil-dabhad');

    // Selecting a new District (Pune) clears Taluka & Village immediately
    fireEvent.click(screen.getAllByText('Nanded')[0]);
    fireEvent.click(screen.getAllByText('Pune')[0]);

    parsed = JSON.parse(screen.getByTestId('state-debug').textContent || '{}');
    expect(parsed.districtId).toBe('dist-pune');
    expect(parsed.subdistrictId).toBeUndefined();
    expect(parsed.villageId).toBeUndefined();

    // Selecting a new State (Karnataka) clears District, Taluka, Village
    fireEvent.click(screen.getAllByText('Maharashtra')[0]);
    fireEvent.click(screen.getAllByText('Karnataka')[0]);

    parsed = JSON.parse(screen.getByTestId('state-debug').textContent || '{}');
    expect(parsed.stateId).toBe('state-ka');
    expect(parsed.districtId).toBeUndefined();
    expect(parsed.subdistrictId).toBeUndefined();
    expect(parsed.villageId).toBeUndefined();
  });

  it('displays error banner with Retry button when states fail to load', async () => {
    (locationApi.getStates as any).mockRejectedValueOnce(new Error('Network offline'));
    render(<Wrapper />);

    await waitFor(() => expect(screen.getByText('Network offline')).toBeInTheDocument());

    (locationApi.getStates as any).mockResolvedValueOnce({ states: MH_STATES });
    fireEvent.click(screen.getByText('Retry'));

    await waitFor(() => expect(screen.queryByText('Network offline')).not.toBeInTheDocument());
  });

  it('supports "Other / Location Not Found?" manual village entry while retaining verified State & District parents', async () => {
    render(<Wrapper allowManualFallback={true} />);

    await waitFor(() => expect(locationApi.getStates).toHaveBeenCalled());
    fireEvent.click(screen.getByText('Select State / UT'));
    fireEvent.click(screen.getByText('Maharashtra'));

    await waitFor(() => expect(locationApi.getDistricts).toHaveBeenCalledWith('state-mh'));
    fireEvent.click(screen.getByText('Select District'));
    fireEvent.click(screen.getByText('Nanded'));

    fireEvent.click(screen.getByText('Other / Location Not Found?'));
    const villageInput = screen.getByPlaceholderText('e.g. Dhanora Bk');
    fireEvent.change(villageInput, { target: { value: 'Dhanora Missing Bk' } });

    const parsed = JSON.parse(screen.getByTestId('state-debug').textContent || '{}');
    expect(parsed.stateId).toBe('state-mh');
    expect(parsed.districtId).toBe('dist-nanded');
    expect(parsed.manualVillageName).toBe('Dhanora Missing Bk');
    expect(screen.getByText(/UNVERIFIED Location/i)).toBeInTheDocument();
  });
});
