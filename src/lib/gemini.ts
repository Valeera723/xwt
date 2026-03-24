import { GoogleGenAI, Type } from "@google/genai";
import { ReceiptData, ReceiptItem } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function parseReceiptImage(base64Data: string, mimeType: string): Promise<ReceiptData> {
  const model = "gemini-3.1-pro-preview";
  
  const prompt = `Analyze this receipt image and extract the items, prices, tax, and tip. 
  Return the data in a structured JSON format. 
  Ensure all prices are numbers. 
  If tax or tip are not found, default to 0.`;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { data: base64Data, mimeType } }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                price: { type: Type.NUMBER }
              },
              required: ["name", "price"]
            }
          },
          tax: { type: Type.NUMBER },
          tip: { type: Type.NUMBER },
          subtotal: { type: Type.NUMBER },
          total: { type: Type.NUMBER }
        },
        required: ["items", "tax", "tip", "subtotal", "total"]
      }
    }
  });

  const result = JSON.parse(response.text || "{}");
  // Add IDs to items
  result.items = result.items.map((item: any, index: number) => ({
    ...item,
    id: `item-${index}`
  }));
  
  return result as ReceiptData;
}

export async function processCommand(
  command: string, 
  items: ReceiptItem[], 
  currentAssignments: Record<string, string[]>
): Promise<{ assignments: { person: string, itemName: string }[], feedback: string }> {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    You are a bill splitting assistant. 
    Current items on receipt: ${JSON.stringify(items.map(i => i.name))}
    Current assignments: ${JSON.stringify(currentAssignments)}
    
    The user command is: "${command}"
    
    Parse the command to identify who is paying for what. 
    A command can assign an item to one or more people. 
    If a person "had" or "shared" something, add them to that item's list of people.
    
    Return a JSON object with:
    1. "assignments": An array of objects with "person" (name) and "itemName" (the closest match from the receipt items).
    2. "feedback": A short, friendly confirmation message of what you understood.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assignments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                person: { type: Type.STRING },
                itemName: { type: Type.STRING }
              },
              required: ["person", "itemName"]
            }
          },
          feedback: { type: Type.STRING }
        },
        required: ["assignments", "feedback"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}
