import axios from 'axios';

const API_BASE = '/api/v1';

const getAuthHeader = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export interface AICommandResponse {
  text: string;
  speechText: string;
  actionType: 'SHIPMENT_STATUS' | 'SHIPMENT_CREATED' | 'SHIPMENT_LIST' | 'HELP' | 'ERROR';
  data?: any;
}

export const aiService = {
  sendAICommand: async (prompt: string): Promise<AICommandResponse> => {
    const response = await axios.post(
      `${API_BASE}/ai/command`,
      { prompt },
      { headers: getAuthHeader() }
    );
    return response.data;
  },
};
