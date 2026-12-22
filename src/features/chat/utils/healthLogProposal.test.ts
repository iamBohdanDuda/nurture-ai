import { parseHealthLogProposal, parseProposedLogs } from './healthLogProposal';

describe('healthLogProposal', () => {
  it('parses valid glucose and blood pressure payloads', () => {
    expect(parseHealthLogProposal({ kind: 'glucose', payload: { value_mgdl: 100.84, context: 'fasting' } }))
      .toEqual({ value_mgdl: 100.8, context: 'fasting' });
    expect(parseHealthLogProposal({ kind: 'blood_pressure', payload: { systolic_mmhg: 128, diastolic_mmhg: 82, pulse_bpm: 76 } }))
      .toEqual({ systolic_mmhg: 128, diastolic_mmhg: 82, pulse_bpm: 76 });
    expect(parseHealthLogProposal({ kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80 } }))
      .toEqual({ systolic_mmhg: 120, diastolic_mmhg: 80 });
  });

  it('keeps normalized logged_at from proposals', () => {
    expect(parseHealthLogProposal({
      kind: 'glucose',
      payload: { value_mgdl: 98, context: 'fasting', logged_at: '2026-12-20T17:00:00.000Z' },
    })).toEqual({ value_mgdl: 98, context: 'fasting', logged_at: '2026-12-20T17:00:00.000Z' });
    expect(parseHealthLogProposal({
      kind: 'blood_pressure',
      payload: { systolic_mmhg: 120, diastolic_mmhg: 80, logged_at: 'invalid' },
    })).toEqual({ systolic_mmhg: 120, diastolic_mmhg: 80 });
  });

  it('rejects malformed or out-of-range proposals', () => {
    expect(parseHealthLogProposal({ kind: 'glucose', payload: { value_mgdl: 5, context: 'fasting' } })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'glucose', payload: { value_mgdl: 98, context: 'after lunch' } })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'glucose', payload: '98' })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'blood_pressure', payload: { systolic_mmhg: 80, diastolic_mmhg: 90 } })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'blood_pressure', payload: { systolic_mmhg: 120.5, diastolic_mmhg: 80 } })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80, pulse_bpm: 10 } })).toBeNull();
    expect(parseHealthLogProposal({ kind: 'weight', payload: { value: 70 } } as never)).toBeNull();
  });

  it('keeps only clean proposed logs and caps them at three', () => {
    expect(parseProposedLogs([
      { kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' } },
      { kind: 'weight', payload: { value: 70 } },
      { kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80 } },
      { kind: 'glucose', payload: { value_mgdl: 110, context: 'post_1h' } },
      { kind: 'glucose', payload: { value_mgdl: 120, context: 'post_2h' } },
    ])).toEqual([
      { kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' } },
      { kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80 } },
      { kind: 'glucose', payload: { value_mgdl: 110, context: 'post_1h' } },
    ]);
    expect(parseProposedLogs('not an array')).toEqual([]);
  });
});
