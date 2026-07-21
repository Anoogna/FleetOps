import { ShipmentAITools, CreateShipmentArgs } from './tools/shipment.tools.js';
import axios from 'axios';

export interface AICommandResponse {
  text: string;
  speechText: string;
  actionType: 'SHIPMENT_STATUS' | 'SHIPMENT_CREATED' | 'SHIPMENT_LIST' | 'HELP' | 'ERROR';
  data?: any;
}

// Built-in Geocoding dictionary for city coordinates lookup
const CITY_COORDINATES: Record<string, { lat: number; lon: number }> = {
  hyderabad: { lat: 17.3850, lon: 78.4867 },
  mumbai: { lat: 19.0760, lon: 72.8777 },
  delhi: { lat: 28.6139, lon: 77.2090 },
  bangalore: { lat: 12.9716, lon: 77.5946 },
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  chennai: { lat: 13.0827, lon: 80.2707 },
  kolkata: { lat: 22.5726, lon: 88.3639 },
  pune: { lat: 18.5204, lon: 73.8567 },
  ahmedabad: { lat: 23.0225, lon: 72.5714 },
  jaipur: { lat: 26.9124, lon: 75.7873 },
  surat: { lat: 21.1702, lon: 72.8311 },
  lucknow: { lat: 26.8467, lon: 80.9462 },
  newyork: { lat: 40.7128, lon: -74.0060 },
  sanfrancisco: { lat: 37.7749, lon: -122.4194 },
  london: { lat: 51.5074, lon: -0.1278 },
  chicago: { lat: 41.8781, lon: -87.6298 },
};

export class AIAgentEngine {
  /**
   * Structured Gemini LLM parsing using gemini-2.5-flash with fallback models
   */
  private static async parseWithGemini(prompt: string): Promise<any | null> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const modelsToTry = [
      'gemini-2.5-flash',
      'gemini-2.0-flash',
      'gemini-flash-latest',
      'gemini-2.5-flash-lite',
    ];

    const systemInstruction = `You are an AI assistant for a logistics system.
Parse the user input and return JSON ONLY with keys:
- "intent": "CREATE_SHIPMENT" | "DELETE_SHIPMENT" | "GET_SHIPMENT_STATUS" | "LIST_SHIPMENTS" | "HELP"
- "customerName": clean recipient full name (eliminate relative clauses like "who lives in...", "living in...")
- "customerCity": city name (e.g. "Hyderabad", "Mumbai")
- "customerAddress": street address or city
- "latitude": estimated numeric latitude if known (e.g. 17.3850) or null
- "longitude": estimated numeric longitude if known (e.g. 78.4867) or null
- "priority": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
- "originWarehouse": origin warehouse name if mentioned or null
- "shipmentIdentifier": shipment ID or number if mentioned (e.g. "SHP-12345") or null

Return ONLY raw JSON, no markdown wrapper.`;

    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await axios.post(
          url,
          {
            contents: [
              {
                parts: [{ text: `${systemInstruction}\nUser prompt: "${prompt}"` }],
              },
            ],
          },
          { timeout: 8000 }
        );

        const textOutput = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (textOutput) {
          const cleanJsonStr = textOutput.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
          const parsed = JSON.parse(cleanJsonStr);
          console.log(`[AI Agent] Successfully parsed prompt using model: ${model}`, parsed);
          return parsed;
        }
      } catch (err: any) {
        console.warn(`[AI Agent] Gemini model ${model} call failed:`, err?.response?.data?.error?.message || err?.message);
      }
    }

    return null;
  }

  /**
   * Process natural language command from Voice or Text input.
   */
  static async processCommand(
    prompt: string,
    userId: string,
    userRole: string
  ): Promise<AICommandResponse> {
    const cleanPrompt = prompt.trim().toLowerCase();

    // 1. Try LLM Parsing (gemini-2.5-flash with fallbacks)
    const llmParsed = await this.parseWithGemini(prompt);

    let intent = llmParsed?.intent;
    let customerName = llmParsed?.customerName;
    let customerCity = llmParsed?.customerCity;
    let customerAddress = llmParsed?.customerAddress;
    let priority = llmParsed?.priority;
    let originWarehouse = llmParsed?.originWarehouse;
    let shipmentIdentifier = llmParsed?.shipmentIdentifier;
    let latitude = llmParsed?.latitude;
    let longitude = llmParsed?.longitude;

    // 2. Fallback NLP extraction if LLM is not configured or failed
    if (!intent) {
      const isCreate =
        cleanPrompt.includes('create') ||
        cleanPrompt.includes('new shipment') ||
        cleanPrompt.includes('add shipment') ||
        cleanPrompt.includes('generate shipment') ||
        cleanPrompt.includes('make shipment') ||
        cleanPrompt.includes('ship to') ||
        cleanPrompt.includes('send to') ||
        cleanPrompt.includes('dispatch to');

      const isDelete =
        cleanPrompt.includes('delete shipment') ||
        cleanPrompt.includes('cancel shipment') ||
        cleanPrompt.includes('remove shipment') ||
        cleanPrompt.includes('delete') ||
        cleanPrompt.includes('cancel');

      const isStatus =
        cleanPrompt.includes('where') ||
        cleanPrompt.includes('status') ||
        cleanPrompt.includes('location') ||
        cleanPrompt.includes('eta') ||
        cleanPrompt.includes('arrive') ||
        cleanPrompt.includes('track') ||
        cleanPrompt.includes('shp-');

      if (isDelete && (cleanPrompt.includes('shipment') || cleanPrompt.includes('shp-'))) {
        intent = 'DELETE_SHIPMENT';
      } else if (isCreate) {
        intent = 'CREATE_SHIPMENT';
      } else if (isStatus || cleanPrompt.includes('list')) {
        intent = 'GET_SHIPMENT_STATUS';
      } else {
        intent = 'HELP';
      }

      // Fallback Priority Parsing
      if (cleanPrompt.includes('critical') || cleanPrompt.includes('urgent')) {
        priority = 'CRITICAL';
      } else if (cleanPrompt.includes('high')) {
        priority = 'HIGH';
      } else if (cleanPrompt.includes('low')) {
        priority = 'LOW';
      } else {
        priority = 'MEDIUM';
      }

      // Fallback Customer & Location parsing (clean relative clauses like "who lives in...")
      // Example: "Create a high priority shipment to Goutham who lives in hyderabad"
      const toMatch = cleanPrompt.match(/(?:to|for|ship to|dispatch to)\s+([a-z0-9\s]+?)(?:\s+(?:who lives in|living in|in|based in|located at|at|from|with|priority)|$)/i);
      if (toMatch && toMatch[1]) {
        const rawName = toMatch[1].trim();
        const forbiddenWords = ['high', 'medium', 'low', 'critical', 'urgent', 'shipment', 'a', 'new', 'priority'];
        if (!forbiddenWords.includes(rawName)) {
          customerName = rawName.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }
      }

      // Extract City from relative clause e.g. "who lives in hyderabad" or "in Mumbai"
      const cityMatch = cleanPrompt.match(/(?:who lives in|living in|based in|in|located in)\s+([a-z\s]+?)(?:\s+(?:with|priority)|$)/i);
      if (cityMatch && cityMatch[1]) {
        const extractedCity = cityMatch[1].trim();
        const forbiddenCityWords = ['high', 'medium', 'low', 'critical', 'urgent', 'shipment', 'a', 'new', 'priority'];
        if (!forbiddenCityWords.includes(extractedCity)) {
          customerCity = extractedCity.charAt(0).toUpperCase() + extractedCity.slice(1);
          customerAddress = customerCity;
        }
      }

      // Extract Origin Warehouse
      const fromMatch = cleanPrompt.match(/(?:from|at warehouse|origin)\s+([a-z0-9\s]+?)(?:\s+(?:to|for|with|priority)|$)/i);
      if (fromMatch && fromMatch[1]) {
        originWarehouse = fromMatch[1].trim();
      }

      // Extract Shipment Number
      const shpMatch = prompt.match(/(SHP-[A-Za-z0-9-]+)/i);
      if (shpMatch) {
        shipmentIdentifier = shpMatch[1];
      }
    }

    // 3. Auto-Geocode coordinates for extracted city if lat/lon missing
    if (customerCity && (!latitude || !longitude)) {
      const cityKey = customerCity.toLowerCase().replace(/[^a-z]/g, '');
      if (CITY_COORDINATES[cityKey]) {
        latitude = CITY_COORDINATES[cityKey].lat;
        longitude = CITY_COORDINATES[cityKey].lon;
      }
    }

    // Handle INTENT: CREATE_SHIPMENT
    if (intent === 'CREATE_SHIPMENT') {
      if (userRole !== 'WAREHOUSE_MANAGER') {
        const text = 'Permission denied: Only Warehouse Managers can create shipments using voice or AI.';
        return {
          text,
          speechText: text,
          actionType: 'ERROR',
        };
      }

      // Strict Location & Address Validation
      if (!customerName && !customerCity && !customerAddress) {
        const text = 'Destination details missing. Please specify recipient name and location (e.g. "Create high priority shipment to Goutham in Hyderabad").';
        return {
          text,
          speechText: text,
          actionType: 'ERROR',
        };
      }

      const createArgs: CreateShipmentArgs = {
        customerName: customerName || 'Recipient',
        destinationCustomerIdentifier: customerName,
        customerCity: customerCity || 'Hyderabad',
        customerAddress: customerAddress || customerCity || '100 Main St',
        latitude: latitude || undefined,
        longitude: longitude || undefined,
        priority: priority || 'MEDIUM',
        originWarehouseIdentifier: originWarehouse,
      };

      const result = await ShipmentAITools.createShipment(createArgs, userId, userRole);

      if (!result.success) {
        return {
          text: result.message,
          speechText: result.message,
          actionType: 'ERROR',
        };
      }

      const s = result.shipment!;
      const text = `Shipment ${s.shipmentNumber} created successfully! Destination: ${s.destination}. Priority: ${s.priority}. Status: ${s.status}. Driver: ${s.driverAssigned}.`;
      const speechText = `Shipment ${s.shipmentNumber} created successfully for ${s.destination}. Priority is ${s.priority.toLowerCase()}.`;

      return {
        text,
        speechText,
        actionType: 'SHIPMENT_CREATED',
        data: s,
      };
    }

    // Handle INTENT: DELETE_SHIPMENT
    if (intent === 'DELETE_SHIPMENT') {
      const shpMatch = prompt.match(/(SHP-[A-Za-z0-9-]+)/i);
      const identifierToDelete = shipmentIdentifier || (shpMatch ? shpMatch[1] : undefined);

      const result = await ShipmentAITools.deleteShipment(identifierToDelete || '', userId, userRole);

      if (!result.success) {
        return {
          text: result.message,
          speechText: result.message,
          actionType: 'ERROR',
        };
      }

      const text = result.message;
      return {
        text,
        speechText: text,
        actionType: 'SHIPMENT_LIST',
        data: result.shipment,
      };
    }

    // Handle INTENT: GET_SHIPMENT_STATUS or LIST_SHIPMENTS
    if (intent === 'GET_SHIPMENT_STATUS' || intent === 'LIST_SHIPMENTS') {
      const shpMatch = prompt.match(/(SHP-[A-Za-z0-9-]+)/i);
      const identifierToQuery = shipmentIdentifier || (shpMatch ? shpMatch[1] : undefined);

      const result = await ShipmentAITools.getShipmentStatus(identifierToQuery, userId, userRole);

      if (!result.success || !result.shipments || result.shipments.length === 0) {
        const text = result.message || 'No shipments matching your query were found.';
        return {
          text,
          speechText: text,
          actionType: 'ERROR',
        };
      }

      if (result.shipments.length === 1 || identifierToQuery) {
        const s = result.shipments[0];
        const text = `Shipment ${s.shipmentNumber} is currently ${s.status.replace('_', ' ')}. Location: ${s.currentLocation.description}. Destination: ${s.destination}. Estimated Arrival: ${s.eta}. Assigned Driver: ${s.driverName}.`;
        const speechText = `Shipment ${s.shipmentNumber} is ${s.status.replace('_', ' ')}. Location is ${s.currentLocation.description}. Expected arrival is ${s.eta}.`;

        return {
          text,
          speechText,
          actionType: 'SHIPMENT_STATUS',
          data: s,
        };
      }

      const text = `Found ${result.shipments.length} active shipments.`;
      const speechText = `Found ${result.shipments.length} active shipments. The latest shipment ${result.shipments[0].shipmentNumber} is ${result.shipments[0].status.replace('_', ' ')}.`;

      return {
        text,
        speechText,
        actionType: 'SHIPMENT_LIST',
        data: result.shipments,
      };
    }

    // Default HELP response
    const helpText = `I am FleetOps AI Assistant. You can ask me:\n- "Where is shipment SHP-..." or "What is the status and ETA of my delivery?"\n- Warehouse Managers can say "Create high priority shipment to Goutham in Hyderabad".`;
    const speechText = `I am your FleetOps AI Assistant. You can ask me to track a shipment, check arrival times, or create a new shipment.`;

    return {
      text: helpText,
      speechText,
      actionType: 'HELP',
    };
  }
}
