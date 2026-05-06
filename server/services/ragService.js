import { ChromaClient } from 'chromadb';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { logger } from '../utils/logger.js';

const COLLECTION_NAME = 'financial_advice';
const CHUNK_SIZE = 400;
const CHUNK_OVERLAP = 50;
const MIN_RELEVANCE_SCORE = 0.2;
const CHROMA_URL = process.env.CHROMA_URL || 'http://127.0.0.1:8000';

let chromaClient;
let adviceCollection;

export const initChromaClient = async () => {
  if (adviceCollection) {
    return adviceCollection;
  }

  try {
    chromaClient = new ChromaClient({ path: CHROMA_URL });
    adviceCollection = await chromaClient.getOrCreateCollection({
      name: COLLECTION_NAME,
    });
    logger.info('Chroma collection ready', { collection: COLLECTION_NAME, url: CHROMA_URL });
    return adviceCollection;
  } catch (error) {
    logger.error('Chroma initialization failed', { error: error.message, url: CHROMA_URL });
    throw error;
  }
};

const chunkText = async (text, metadata = {}) => {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ['\n\n', '\n', '.', '!', '?', ';', ' '],
  });

  const chunks = await splitter.splitText(text);
  return chunks.map((chunk, idx) => ({
    content: chunk,
    metadata: {
      ...metadata,
      chunk_index: idx,
      chunk_count: chunks.length,
    },
  }));
};

export const addDocumentsToChroma = async (documents) => {
  const collection = await initChromaClient();
  logger.info('Adding documents to Chroma', { count: documents.length });

  for (const doc of documents) {
    const { text, source, topic, category } = doc;

    if (!text || !source) {
      logger.warn('Skipping document: missing text or source', { doc });
      continue;
    }

    const chunks = await chunkText(text, {
      source,
      topic: topic || 'general',
      category: category || 'advice',
    });

    for (const chunk of chunks) {
      try {
        const docId = `${source}_chunk_${chunk.metadata.chunk_index}_${Date.now()}`;
        await collection.add({
          ids: [docId],
          documents: [chunk.content],
          metadatas: [chunk.metadata],
        });
      } catch (error) {
        logger.error('Failed to add chunk to Chroma', { error: error.message });
      }
    }
  }

  logger.info('Documents added to Chroma', { totalDocuments: documents.length });
};

export const getRelevantDocs = async (query, topK = 5) => {
  if (!query || !query.trim()) {
    return [];
  }

  try {
    const collection = await initChromaClient();
    const results = await collection.query({
      queryTexts: [query],
      nResults: topK,
      where: { category: 'advice' },
    });

    if (!results || !results.documents || !results.documents[0]?.length) {
      return [];
    }

    const documents = results.documents[0] || [];
    const metadatas = results.metadatas[0] || [];
    const distances = Array.isArray(results.distances?.[0]) ? results.distances[0] : null;

    const ranked = documents
      .map((content, idx) => ({
        content,
        metadata: metadatas[idx] || {},
        score: distances ? (1 - Number(distances[idx] ?? 1)) : 1,
      }))
      .filter((doc) => doc.score >= MIN_RELEVANCE_SCORE)
      .sort((a, b) => b.score - a.score);

    return ranked.length ? ranked.slice(0, topK) : documents.slice(0, topK).map((content, idx) => ({
      content,
      metadata: metadatas[idx] || {},
      score: 1,
    }));
  } catch (error) {
    logger.error('Error retrieving documents from Chroma', {
      error: error.message,
      query,
    });
    return [];
  }
};

export const buildRagPrompt = (question, docs) => {
  if (!docs || docs.length === 0) {
    return `
Question: ${question}

Context: No relevant financial advice documents found.

Response: I don't have relevant information to answer this question. Please ask about financial advice topics like saving, budgeting, or spending reduction strategies.`;
  }

  const context = docs
    .map((doc, idx) => `[Source ${idx + 1}] ${doc.content}`)
    .join('\n\n');

  const sourceList = Array.from(
    new Set(docs.map((d) => d.metadata?.source || 'Unknown'))
  ).join(', ');

  return `
You are a financial advisor providing practical advice based ONLY on the provided documents.

CRITICAL RULES:
1. ONLY use information from the provided context
2. NEVER invent financial advice outside the documents
3. NEVER make claims without supporting evidence from the context
4. Be specific and actionable
5. If context doesn't answer the question, say so clearly

Provided Financial Advice Context:
${context}

User Question: ${question}

Sources: ${sourceList}

Please provide helpful financial advice based strictly on the context provided above.`;
};

export const callRagLLM = async (prompt, callLLM) => {
  try {
    const response = await callLLM(prompt, {
      maxTokens: 300,
      temperature: 0.3,
      systemPrompt: 'You are a financial advisor. Answer only using provided sources. Do not invent advice.',
      fallbackText: 'I don\'t have relevant information to answer this question.',
    });
    return response;
  } catch (error) {
    logger.error('RAG LLM call failed', { error: error.message });
    return 'Unable to provide advice right now. Please try again.';
  }
};

export const getRagStatus = async () => {
  try {
    const collection = await initChromaClient();
    const count = await collection.count();
    return {
      status: 'operational',
      documentsStored: count,
      storageType: 'chromadb',
      chromaUrl: CHROMA_URL,
      minRelevanceScore: MIN_RELEVANCE_SCORE,
      chunkSize: CHUNK_SIZE,
    };
  } catch (error) {
    return {
      status: 'error',
      error: error.message,
      storageType: 'chromadb',
      chromaUrl: CHROMA_URL,
    };
  }
};

export default {
  initChromaClient,
  addDocumentsToChroma,
  getRelevantDocs,
  buildRagPrompt,
  callRagLLM,
  getRagStatus,
};