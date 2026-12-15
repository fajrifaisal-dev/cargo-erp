'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ComproFaq } from '@/lib/compro-data';

interface ComproFaqAccordionProps {
  faqs: ComproFaq[];
}

export function ComproFaqAccordion({ faqs }: ComproFaqAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={faq.question}
            className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors"
            >
              <span className="font-bold text-sm sm:text-base text-slate-900">
                {faq.question}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 flex-shrink-0 transition-transform ${
                  isOpen ? 'rotate-180 text-[#DC2626]' : ''
                }`}
              />
            </button>
            {isOpen && (
              <div className="px-5 pb-4 pt-0.5 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                {faq.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
