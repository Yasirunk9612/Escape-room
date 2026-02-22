export class ApiService {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  async fetchPuzzle(retries = 3, timeoutMs = 8000) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        const response = await fetch(this.baseUrl, {
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        if (!data || data.solution === undefined || !data.question) {
          throw new Error("Invalid payload format received from API.");
        }

        return data; // { question: url, solution: int }

      } catch (error) {
        console.warn(`Attempt ${attempt} failed: ${error.message}`);
        if (attempt === retries) {
          throw new Error(`Connection failed. Please check network.`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }
}
