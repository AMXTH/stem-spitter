import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { Knob, HoldButton, SkinPicker, SlideSwitch } from '../../src/ui/hw/kit';
import { useSkin } from '../../src/store/skin';

afterEach(cleanup);

describe('Knob', () => {
  it('steps with arrow keys and clamps', () => {
    const onChange = vi.fn();
    const { getByRole } = render(<Knob label="Gate" value={5} min={-5} max={5} onChange={onChange} />);
    const k = getByRole('slider');
    expect(k.getAttribute('aria-valuenow')).toBe('5');
    fireEvent.keyDown(k, { key: 'ArrowRight' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(k, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenCalledWith(4);
  });
});

describe('HoldButton', () => {
  it('confirms only after being held for ms', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const { getByRole } = render(<HoldButton label="Hold to export" ms={1200} onConfirm={onConfirm} />);
    const b = getByRole('button');
    fireEvent.pointerDown(b); act(() => { vi.advanceTimersByTime(600); }); fireEvent.pointerUp(b);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.pointerDown(b); act(() => { vi.advanceTimersByTime(1300); });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('SlideSwitch', () => {
  it('toggles between its two sides', () => {
    const onChange = vi.fn();
    const { getByRole } = render(<SlideSwitch left="METER" right="WAVE" value="right" onChange={onChange} />);
    fireEvent.click(getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith('left');
  });
});

describe('SkinPicker', () => {
  it('shows only the current skin until tapped, then all four, then collapses on pick', () => {
    useSkin.setState(useSkin.getInitialState());
    const { getAllByRole, getByLabelText } = render(<SkinPicker />);
    expect(getAllByRole('radio').length).toBe(1);
    fireEvent.click(getByLabelText(/Skin: Cream/));
    expect(getAllByRole('radio').length).toBe(4);
    fireEvent.click(getByLabelText(/Skin: Red/));
    expect(useSkin.getState().skinId).toBe('redgreen');
    expect(getAllByRole('radio').length).toBe(1);
  });
  it('FLIP flips the current skin', () => {
    useSkin.setState(useSkin.getInitialState());
    const { getByRole } = render(<SkinPicker />);
    fireEvent.click(getByRole('switch', { name: 'Flip colours' }));
    expect(useSkin.getState().flipped).toBe(false);
  });
});
