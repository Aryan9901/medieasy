// SymptomAnalysisApp.tsx
import React, { useState } from 'react';
import { SymptomForm } from '../SymptomForm';
import { AnalysisResults } from '../AnalysisResults';
import { SymptomCheckInput, SymptomAnalysis } from './symptom';
import { analyzeSymptoms } from '../utils/symptomAnalyzer';

const SymptomAnalysisApp: React.FC = () => {
  const [analysis, setAnalysis] = useState<SymptomAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleSubmit = async (input: SymptomCheckInput) => {
    setIsAnalyzing(true);

    await new Promise(resolve => setTimeout(resolve, 1500));

    const result = analyzeSymptoms(input);
    setAnalysis(result);
    setIsAnalyzing(false);
  };

  const handleBack = () => {
    setAnalysis(null);
  };

  return (
    <div className="bg-gradient-to-br from-blue-50 via-cyan-50 to-teal-50 -mx-4 sm:-mx-6 lg:-mx-8 -my-6 lg:-my-8 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 min-h-[calc(100vh-64px)]">
      {/* Negative margins to bleed out of container, then re-add padding */}
      <div className="max-w-4xl mx-auto flex flex-col items-center">{/* Use consistent container */}
        {!analysis ? (
          <SymptomForm onSubmit={handleSubmit} isAnalyzing={isAnalyzing} />
        ) : (
          <AnalysisResults analysis={analysis} onBack={handleBack} />
        )}
      </div>
    </div>
  );
};

export default SymptomAnalysisApp;
