const fs = require('fs');
const path = require('path');
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

const apiKey = '5393d1059fa279ca9052d2d46b9fd2dfa4a5154d';
const url = 'https://api.deepgram.com/v1/listen?model=nova-2&language=multi&punctuate=true&utterances=true&smart_format=true';

async function testFetch() {
    console.log('Testing fetch to Deepgram...');
    // Create a dummy mp3 (just random bytes)
    const audioData = Buffer.alloc(1024);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Token ${apiKey}`,
                'Content-Type': 'audio/mp3',
            },
            body: audioData,
        });

        console.log('Status:', response.status);
        if (!response.ok) {
            console.log('Error text:', await response.text());
        } else {
            console.log('Success!');
            console.log(await response.json());
        }
    } catch (err) {
        console.error('Fetch failed:', err);
        if (err.cause) console.error('Cause:', err.cause);
    }
}

testFetch();
