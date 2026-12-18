import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const getReportFilters = async () => {
  try {
    const response = await axios.get(`${API_URL}/reports/filters`);
    return response.data;
  } catch (error) {
    console.error('Error fetching report filters:', error);
    throw error;
  }
};

const getMercaderistasReport = async (filters) => {
  try {
    const response = await axios.get(`${API_URL}/reports/mercaderistas`, { params: filters });
    return response.data;
  } catch (error) {
    console.error('Error fetching mercaderistas report:', error);
    throw error;
  }
};

export { getMercaderistasReport, getReportFilters };
