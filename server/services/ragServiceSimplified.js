/**
 * Simplified RAG Service using in-memory vector store
 * Stores financial advice documents and retrieves them via cosine similarity
 * 
 * This is a lightweight alternative to ChromaDB that works without external dependencies
 */

import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { logger } from '../utils/logger.js';

const CHUNK_SIZE = 400;
const CHUNK_OVERLAP = 50;
const MIN_RELEVANCE_SCORE = 0.4;

// In-memory document store: array of { id, content, metadata, embedding }
let documentStore = [];

/**
 * Simple TF-IDF based embedding (no ML model required)
 * Creates a sparse vector representation for basic similarity matching
 */
const createSimpleEmbedding = (text) => {
  const words = text.toLowerCase().split(/\W+/).filter(w => w.length > 2);
  const embedding = {};
  
  // Simple TF scoring
  const totalWords = words.length;
  for (const word of words) {
    embedding[word] = (embedding[word] || 0) + 1 / totalWords;
  }
  
  return embedding;
};

/**
 * Cosine similarity between two embedding vectors
 */
const cosineSimilarity = (embedding1, embedding2) => {
  const allKeys = new Set([...Object.keys(embedding1), ...Object.keys(embedding2)]);
  
  let dotProduct = 0;
  let magnitude1 = 0;
  let magnitude2 = 0;
  
  for (const key of allKeys) {
    const val1 = embedding1[key] || 0;
    const val2 = embedding2[key] || 0;
    
    dotProduct += val1 * val2;
    magnitude1 += val1 * val1;
    magnitude2 += val2 * val2;
  }
  
  const denominator = Math.sqrt(magnitude1) * Math.sqrt(magnitude2);
  return denominator === 0 ? 0 : dotProduct / denominator;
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
  logger.info('Adding documents to RAG store', { count: documents.length });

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
        const docId = `${source}_chunk_${chunk.metadata.chunk_index}`;
        const embedding = createSimpleEmbedding(chunk.content);
        
        documentStore.push({
          id: docId,
          content: chunk.content,
          metadata: chunk.metadata,
          embedding,
        });
      } catch (error) {
        logger.error('Failed to add chunk to store', { error: error.message });
      }
    }
  }

  logger.info('Documents added to RAG store', { 
    totalDocuments: documents.length,
    totalChunks: documentStore.length,
  });
};

export const getRelevantDocs = async (query, topK = 5) => {
  if (!query || !query.trim()) {
    logger.warn('Empty query provided to getRelevantDocs');
    return [];
  }

  try {
    if (documentStore.length === 0) {
      logger.warn('Document store is empty, no RAG documents available');
      return [];
    }

    // Create embedding for query
    const queryEmbedding = createSimpleEmbedding(query);

    // Score all documents
    const scoredDocs = documentStore.map((doc) => ({
      ...doc,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
    }));

    // Filter by relevance and sort
    const relevantDocs = scoredDocs
      .filter((doc) => doc.score >= MIN_RELEVANCE_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((doc) => ({
        content: doc.content,
        metadata: doc.metadata,
        score: doc.score,
      }));

    logger.info('Retrieved relevant documents', {
      query: query.substring(0, 50),
      found: relevantDocs.length,
      threshold: MIN_RELEVANCE_SCORE,
    });

    return relevantDocs;
  } catch (error) {
    logger.error('Error retrieving documents from RAG store', { 
      error: error.message,
    });
    return [];
  }
};

export const buildRagPrompt = (question, docs) => {
  if (!docs || docs.length === 0) {
    return `You are a helpful financial advisor. Answer this question based on your knowledge:\n\nQuestion: ${question}`;
  }

  const context = docs
    .map((doc, idx) => {
      const source = doc.metadata?.source || 'Unknown Source';
      return `[Source ${idx + 1}] ${doc.content}`;
    })
    .join('\n\n');

  const sourceList = Array.from(
    new Set(docs.map((d) => d.metadata?.source || 'Unknown'))
  ).join(', ');

  return `You are a financial advisor. Answer ONLY using the provided context below. Do not invent advice outside the documents. Always cite your sources.

CRITICAL RULES:
1. ONLY use information from the provided context
2. NEVER invent financial advice outside the documents
3. ALWAYS cite sources when making recommendations
4. If information is not in context, say "I don't have specific guidance on that topic"

Provided Financial Advice Context:
${context}

User Question: ${question}

Sources: ${sourceList}

Please provide helpful financial advice based strictly on the context provided above.`;
};

export const callRagLLM = async (prompt, callLLMFn) => {
  try {
    const response = await callLLMFn(prompt, {
      maxTokens: 400,
      temperature: 0.3,
      systemPrompt:
        'Answer only using provided sources. Do not invent advice. Always cite sources.',
    });

    return response;
  } catch (error) {
    logger.error('Error calling RAG LLM', { error: error.message });
    return 'I apologize, but I encountered an error while trying to provide financial advice. Please try again.';
  }
};

/**
 * Get system status info about the RAG system
 */
export const getRagStatus = () => {
  return {
    status: 'operational',
    documentsStored: documentStore.length,
    storageType: 'in-memory',
    minRelevanceScore: MIN_RELEVANCE_SCORE,
    chunkSize: CHUNK_SIZE,
  };
};

/**
 * Clear all stored documents (for testing/reset)
 */
export const clearRAGStore = () => {
  documentStore = [];
  logger.info('RAG document store cleared');
};
