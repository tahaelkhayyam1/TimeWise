'use client';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MessageSquareQuote } from 'lucide-react';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection } from 'firebase/firestore';

interface Quote {
  text: string;
  author: string;
}

export function QuoteCard() {
  const firestore = useFirestore();
  const quotesRef = useMemoFirebase(() => collection(firestore, 'quotes'), [firestore]);
  const { data: quotes, isLoading } = useCollection<Quote>(quotesRef);
  const [randomQuote, setRandomQuote] = useState<Quote | null>(null);

  useEffect(() => {
    if (quotes && quotes.length > 0) {
      const randomIndex = Math.floor(Math.random() * quotes.length);
      setRandomQuote(quotes[randomIndex]);
    }
  }, [quotes]);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareQuote /> دعاء اليوم
        </CardTitle>
      </CardHeader>
      <CardContent className="text-center">
        {isLoading ? (
          <p className="text-muted-foreground">Loading quote...</p>
        ) : randomQuote ? (
          <div dir="rtl" className="font-quran">
            <p className="text-2xl leading-relaxed">"{randomQuote.text}"</p>
            <p className="mt-4 text-left text-sm font-medium text-primary">
              - {randomQuote.author}
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">No quotes available.</p>
        )}
      </CardContent>
    </Card>
  );
}
