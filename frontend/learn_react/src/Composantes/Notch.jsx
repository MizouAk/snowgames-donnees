import React, { useState } from 'react';
import './Notch.css';  // استيراد ملف الـ CSS الخاص بـ notch
import SmartToyIcon from '@mui/icons-material/SmartToy';


const Notch = () => {
    const [showChat, setShowChat] = useState(false);
    const [messages, setMessages] = useState([
        {
            id: 1,
            text: "Hey Gamer! 👋 Je suis GamerBot, ton assistant virtuel. Pose-moi des questions sur nos produits, prix, livraison... Je suis là pour t'aider !",
            sender: "bot"
        }
    ]);
    const [input, setInput] = useState("");

    const toggleChat = () => {
        setShowChat(!showChat);  // تغيير حالة الـ chat عند الضغط
    };

    const handleSendMessage = () => {
        if (!input.trim()) return;

        // Add user message
        const userMessage = {
            id: messages.length + 1,
            text: input,
            sender: "user"
        };

        setMessages([...messages, userMessage]);
        setInput("");

        // Simulate bot response
        setTimeout(() => {
            const botMessage = {
                id: messages.length + 2,
                text: "Merci pour votre message! Je suis en cours d'apprentissage. Comment puis-je vous aider?",
                sender: "bot"
            };
            setMessages(prev => [...prev, botMessage]);
        }, 1000);
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            handleSendMessage();
        }
    };

    return (
        <div>
            {/* الـ Notch المستطيلة */}
            <div className="notch" onClick={toggleChat}>
                <div className="notch-icon">
                    {/* أيقونة الـ chatbot */}
                    <SmartToyIcon sx={{ color: 'white', fontSize: '24px' }} />
                </div>
            </div>

            {/* عندما يتم تفعيل chat */}
            {showChat && (
                <div className="chat-box">
                    <div className="chat-header">
                        <div className="chat-title">
                            <h3>GamerBot</h3>
                            <span className="status">En ligne</span>
                        </div>
                        <div className="close-chat" onClick={toggleChat}>X</div>
                    </div>
                    <div className="chat-messages">
                        {messages.map((msg) => (
                            <div key={msg.id} className={`message ${msg.sender}`}>
                                <p>{msg.text}</p>
                            </div>
                        ))}
                    </div>
                    <div className="chat-input">
                        <input
                            type="text"
                            placeholder="Tape ton message..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyPress={handleKeyPress}
                        />
                        <button
                            className='chat-input-button'
                            onClick={handleSendMessage}
                            disabled={!input.trim()}
                        >
                            Envoyer
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Notch;
