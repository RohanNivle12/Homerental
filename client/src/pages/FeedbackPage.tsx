import React from 'react';
import { FeedbackCenter } from '../components/feedback/FeedbackCenter';

export const FeedbackPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <FeedbackCenter />
      </div>
    </div>
  );
};
