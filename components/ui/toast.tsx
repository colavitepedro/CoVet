export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
}

interface ToastStackProps {
  messages: ToastMessage[];
}

export function ToastStack({ messages }: ToastStackProps) {
  if (messages.length === 0) return null;

  return (
    <div className="ui-toast-region" aria-live="polite" aria-atomic="true">
      {messages.map((message) => (
        <div key={message.id} className="ui-toast">
          <p className="ui-toast-title">{message.title}</p>
          {message.description ? (
            <p className="ui-toast-description">{message.description}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
