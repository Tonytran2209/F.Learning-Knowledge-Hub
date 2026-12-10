// One ordered route through all sections, including optional reading.
export function courseSteps(module) {
  return [
    ...module.reads.map((r, index) => ({ section: 'read', index, title: r.title })),
    ...module.practice.map((p, index) => ({ section: 'practice', index, title: p.label || p.title || `Bài thực hành ${index + 1}` })),
    ...(module.more || []).map((m, index) => ({ section: 'more', index, title: m.t })),
  ];
}
export function stepPosition(steps, state) {
  return Math.max(0, steps.findIndex(s => s.section === state.tab && s.index === state[state.tab + 'Idx']));
}
