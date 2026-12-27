import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, ChevronRight } from 'lucide-react';
import {
  PRESET_CATEGORIES,
  QUICK_PROMPT_PRESETS,
  type PresetCategory,
  type QuickPromptPreset,
} from '../utils/quickPromptPresets';

interface QuickPromptPresetsProps {
  variant: 'hero' | 'compact';
  onSelectPreset: (preset: QuickPromptPreset) => void;
  activeMode?: PresetCategory;
  disabled?: boolean;
}

const MODE_BADGE_STYLES: Record<string, string> = {
  'threejs-3d': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
  'arcade-2d': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  'react-web': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
  'landing-page': 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  'photo-edit': 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/25',
};

export default function QuickPromptPresets({
  variant,
  onSelectPreset,
  activeMode,
  disabled = false,
}: QuickPromptPresetsProps) {
  const [selectedCategory, setSelectedCategory] = useState<PresetCategory>('all');
  const [expanded, setExpanded] = useState(true);

  const filteredPresets = useMemo(() => {
    const cat = selectedCategory;
    if (cat === 'all') {
      return variant === 'hero'
        ? QUICK_PROMPT_PRESETS.filter((p) => p.popular)
        : QUICK_PROMPT_PRESETS;
    }
    return QUICK_PROMPT_PRESETS.filter((p) => p.mode === cat);
  }, [selectedCategory, variant]);

  if (variant === 'hero') {
    return (
      <div className="mb-3.5 sm:mb-4 space-y-2.5">
        {/* Header & Category Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Preset Prompt Populer</span>
            <span className="text-[10px] font-normal text-slate-500 hidden sm:inline">
              — klik untuk langsung mengisi ide
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {PRESET_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer border ${
                  selectedCategory === cat.id
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Responsive Preset Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {filteredPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPreset(preset)}
              className={`group text-left p-2.5 sm:p-3 rounded-xl bg-slate-900/85 hover:bg-slate-800/90 border transition-all duration-200 flex flex-col justify-between gap-1.5 cursor-pointer disabled:opacity-50 ${
                activeMode === preset.mode && selectedCategory === preset.mode
                  ? 'border-sky-500/60'
                  : 'border-slate-800/90 hover:border-sky-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-base leading-none" aria-hidden="true">
                  {preset.emoji}
                </span>
                <span
                  className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
                    MODE_BADGE_STYLES[preset.mode] || 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {preset.modeLabel}
                </span>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-100 group-hover:text-sky-300 transition-colors line-clamp-1">
                  {preset.title}
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                  {preset.desc}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Compact Studio variant placed directly above the Playground chat input bar
  return (
    <div className="border-t border-slate-800/70 bg-slate-950/95 px-2.5 sm:px-3 pt-2 pb-1.5 space-y-1.5 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300 hover:text-amber-200 whitespace-nowrap cursor-pointer shrink-0 mr-1"
          >
            <Flame className="w-3 h-3" />
            <span>Preset</span>
            {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>

          {expanded &&
            PRESET_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {cat.label}
              </button>
            ))}
        </div>
      </div>

      {expanded && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {filteredPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPreset(preset)}
              title={preset.prompt}
              className="group text-[11px] shrink-0 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 hover:text-white border border-slate-800 hover:border-sky-500/50 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span aria-hidden="true">{preset.emoji}</span>
              <span className="font-medium">{preset.title}</span>
              <ChevronRight className="w-3 h-3 text-slate-500 group-hover:text-sky-400" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
