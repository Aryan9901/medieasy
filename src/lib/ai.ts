import { apiClient } from "./supabase";

export interface SymptomAnalysis {
  severity: 'low' | 'medium' | 'high' | 'emergency';
  possibleConditions: string[];
  recommendations: string[];
  urgency: string;
  shouldSeeDoctor: boolean;
  source?: string;
}

export async function analyzeSymptoms(
  symptomsArray: string[],
  age: number,
  gender: string
): Promise<SymptomAnalysis | null> {
  try {
    const response = await apiClient.post<{ diagnosis: SymptomAnalysis }>("/getDiagnosis", {
      age,
      gender,
      symptoms: symptomsArray.join(", "),
    });

    if (response.error || !response.data?.diagnosis) {
      console.error("Diagnosis API error:", response.error);
      return null;
    }

    return response.data.diagnosis;
  } catch (error) {
    console.error("Error calling backend API:", error);
    return null;
  }
}