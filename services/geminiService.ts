import { GoogleGenAI, Type } from "@google/genai";
import { SensorReading, FusedStatus, PalmScanResult, FusedAnalysis, SimulationMode } from "../types";

const generateSimPrompt = (mode: SimulationMode): string => `
Simulate one wearable sensor reading for a person in a '${mode}' state. Output only JSON with the specified schema.
The 'sim_mode' field must be exactly '${mode}'.
The values for 'EDA_uS' and 'HR_bpm' must fall within the realistic ranges for the chosen '${mode}' mode:
- Resting: EDA 2.0–5.0, HR 60–72
- Active: EDA 5.0–9.0, HR 72–85
- Trigger: EDA 10.0–15.0, HR 85–105

The 'EDA_baseline_uS' and 'HR_baseline_bpm' values should be within the 'Resting' range.
Pick realistic decimals for all numeric values. The timestamp should be a current ISO 8601 string.
The user_id should be a random alphanumeric string.
The notes field should briefly describe the simulation, reflecting the '${mode}' state.
`;

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    user_id: { type: Type.STRING, description: "A unique identifier for the user." },
    timestamp: { type: Type.STRING, description: "The ISO 8601 timestamp of the reading." },
    sim_mode: { type: Type.STRING, description: "The simulated activity mode: Resting, Active, or Trigger." },
    EDA_uS: { type: Type.NUMBER, description: "Electrodermal activity in microsiemens (μS)." },
    HR_bpm: { type: Type.NUMBER, description: "Heart rate in beats per minute (bpm)." },
    EDA_baseline_uS: { type: Type.NUMBER, description: "Baseline electrodermal activity in microsiemens (μS)." },
    HR_baseline_bpm: { type: Type.NUMBER, description: "Baseline heart rate in beats per minute (bpm)." },
    notes: { type: Type.STRING, description: "A brief note about the simulated reading." },
  },
  required: ["user_id", "timestamp", "sim_mode", "EDA_uS", "HR_bpm", "EDA_baseline_uS", "HR_baseline_bpm", "notes"]
};


export async function generateSensorReading(mode: SimulationMode): Promise<SensorReading> {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: generateSimPrompt(mode),
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 1, // Increase creativity for varied results
      },
    });

    const jsonString = response.text.trim();
    const data = JSON.parse(jsonString);

    // Basic validation
    if (!data.sim_mode || data.sim_mode !== mode) {
        console.warn(`Mismatched sim_mode: expected ${mode}, got ${data.sim_mode}. Correcting.`);
        data.sim_mode = mode; // Enforce the correct mode
    }

    return data as SensorReading;
  } catch (error) {
    console.error("Error generating sensor reading with Gemini:", error);
    throw new Error("Failed to generate sensor reading. Please check your API key and network connection.");
  }
}

const PALM_PROMPT = `Analyze the image of a person's palm. Respond with "Moisture detected." if there are visible signs of sweat or moisture (like shininess or droplets). Respond with "No significant moisture." if the palm appears dry. Be concise.`;

export async function analyzePalmImage(base64ImageData: string): Promise<Extract<PalmScanResult, 'Moisture detected.' | 'No significant moisture.'>> {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  try {
    const imagePart = {
      inlineData: {
        mimeType: 'image/jpeg',
        data: base64ImageData,
      },
    };
    const textPart = { text: PALM_PROMPT };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [imagePart, textPart] },
    });

    const resultText = response.text.trim();
    if (resultText === 'Moisture detected.' || resultText === 'No significant moisture.') {
        return resultText;
    }
    console.warn("Unexpected response from palm analysis:", resultText);
    return 'No significant moisture.'; // Default to a safe value
  } catch (error) {
    console.error("Error analyzing palm image:", error);
    throw new Error("Failed to analyze palm image.");
  }
}

const fusedStatusSchema = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      enum: ['Stable', 'Early Alert', 'Episode Likely'],
      description: "The assessed user state."
    },
    explanation: {
      type: Type.STRING,
      description: "A concise, professional explanation for the status based on the inputs, suitable for the user to read."
    }
  },
  required: ['status', 'explanation']
};

export async function getFusedStatus(eda: number, palmResult: PalmScanResult): Promise<FusedAnalysis> {
   if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const FUSION_PROMPT = `A wearable device reports an EDA reading of ${eda.toFixed(2)} μS and a palm scan reports "${palmResult}". 
Based on these two inputs, provide a fused analysis of the user's state. 
Output a JSON object with 'status' and 'explanation'.

Guidelines for 'status' (these align with the sensor's simulation modes):
- "Stable": EDA is in the resting range (e.g., < 5.0) and the palm scan shows "No significant moisture.".
- "Early Alert": EDA is in the active range (e.g., 5.0-10.0) OR the palm scan shows "Moisture detected." when EDA is below 10.0.
- "Episode Likely": EDA is in the trigger range (e.g., >= 10.0) OR EDA is in the active range (5.0-10.0) and the palm scan also shows "Moisture detected.".

The 'explanation' should be a brief, professional judgment explaining the result to the user.
Example for "Early Alert": "Your EDA reading is elevated, suggesting an increase in physiological arousal. Consider monitoring your state."`;

  try {
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: FUSION_PROMPT,
        config: {
          responseMimeType: "application/json",
          responseSchema: fusedStatusSchema,
        }
    });

    const jsonString = response.text.trim();
    const data = JSON.parse(jsonString);

     if (!data.status || !['Stable', 'Early Alert', 'Episode Likely'].includes(data.status) || !data.explanation) {
        throw new Error("Invalid fused analysis in response");
    }

    return data as FusedAnalysis;
  } catch (error) {
     console.error("Error getting fused status:", error);
     // Fallback logic also needs to return the new shape
    if (eda >= 10.0 || (eda >= 5.0 && palmResult === 'Moisture detected.')) {
      return { status: 'Episode Likely', explanation: 'High stress indicators detected based on sensor readings and palm scan. Please take a moment to relax and re-center.' };
    } else if (eda >= 5.0 || palmResult === 'Moisture detected.') {
      return { status: 'Early Alert', explanation: 'Slight elevation in stress indicators detected. Consider taking a short break or a few deep breaths.' };
    } else {
      return { status: 'Stable', explanation: 'All clear. Your readings are within the normal range.' };
    }
  }
}