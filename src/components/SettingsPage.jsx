'use client';

import { useState, useEffect } from 'react';
import { Form, Input, Select, Switch, Button, Typography, message, Card, Space } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';

const { Title } = Typography;

export default function SettingsPage({ onBack }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    async function loadConfig() {
      try {
        const result = await window.electronAPI.loadOcrConfig();
        if (result.success && result.data) {
          form.setFieldsValue(result.data);
        }
      } catch (error) {
        message.error('加载配置失败');
      } finally {
        setInitialLoading(false);
      }
    }
    loadConfig();
  }, [form]);

  const handleSave = async (values) => {
    setLoading(true);
    try {
      const result = await window.electronAPI.saveOcrConfig(values);
      if (result.success) {
        message.success('保存成功');
      } else {
        message.error(result.error || '保存失败');
      }
    } catch (error) {
      message.error('保存配置失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#f5f5f5' }}>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center mb-6">
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            className="mr-3"
          >
            返回
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            设置
          </Title>
        </div>

        <Card loading={initialLoading}>
          <Title level={5} style={{ marginTop: 0 }}>OCR 服务配置</Title>
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSave}
            initialValues={{
              provider: 'tencent',
              secretId: '',
              secretKey: '',
              autoOcr: false,
            }}
          >
            <Form.Item
              label="OCR 服务商"
              name="provider"
            >
              <Select>
                <Select.Option value="tencent">腾讯云</Select.Option>
              </Select>
            </Form.Item>

            <Form.Item
              label="SecretId"
              name="secretId"
              rules={[{ required: true, message: '请输入 SecretId' }]}
            >
              <Input placeholder="请输入腾讯云 SecretId" />
            </Form.Item>

            <Form.Item
              label="SecretKey"
              name="secretKey"
              rules={[{ required: true, message: '请输入 SecretKey' }]}
            >
              <Input.Password placeholder="请输入腾讯云 SecretKey" />
            </Form.Item>

            <Form.Item
              label="自动 OCR 识别"
              name="autoOcr"
              valuePropName="checked"
              extra="开启后，选择文件时将自动对缺少信息的发票发起 OCR 识别"
            >
              <Switch />
            </Form.Item>

            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  );
}
