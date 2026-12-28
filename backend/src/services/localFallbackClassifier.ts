import type { Category } from "../types/models";
import type { ClassificationRequest, ClassificationResult, Classifier } from "./openaiClassifier";

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "your",
  "have",
  "will",
  "are",
  "not",
  "but",
  "any",
  "all"
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function matchesCategory(haystack: string, category: Category): boolean {
  const words = new Set([
    ...extractKeywords(category.name),
    ...extractKeywords(category.description)
  ]);

  for (const word of words) {
    if (haystack.includes(word)) {
      return true;
    }
    const stem = word.length > 4 ? word.slice(0, -1) : word;
    if (stem.length >= 4 && haystack.includes(stem)) {
      return true;
    }
  }
  return false;
}

export class LocalFallbackClassifier implements Classifier {
  async classify(request: ClassificationRequest): Promise<ClassificationResult> {
    const combinedText = [request.textContent ?? "", ...request.correlatedTexts]
      .join(" ")
      .toLowerCase();

    const matched: string[] = [];
    for (const category of request.activeCategories) {
      if (matchesCategory(combinedText, category)) {
        matched.push(category.name);
      }
    }

    if (matched.length === 0 && request.activeCategories.length > 0) {
      if (request.imagePath) {
        matched.push(request.activeCategories[0].name);
      }
    }

    return {
      existingCategories: matched,
      newCategories: []
    };
  }
}
